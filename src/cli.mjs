#!/usr/bin/env node
import { readFile, writeFile, stat } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { validate, plan, key } from "./planner.mjs";

const API = "https://discord.com/api/v10";
const VIEW = 1n << 10n;
const MANAGE_CHANNELS = 1n << 4n;
const MANAGE_ROLES = 1n << 28n;
const ADMIN = 1n << 3n;
const usage = "node src/cli.mjs backup|plan|restore GUILD_ID SNAPSHOT.json [--apply]";

async function request(token, path, method = "GET", body) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const res = await fetch(API + path, {
      method, redirect: "error", signal: AbortSignal.timeout(30000),
      headers: { Authorization: "Bot " + token, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    if (res.status === 429 && attempt < 2) {
      const data = await res.json();
      const wait = Number(data.retry_after);
      if (!Number.isFinite(wait) || wait < 0 || wait > 30) throw new Error("Rate limit: retry later");
      await sleep(Math.ceil(wait * 1000) + 100);
      continue;
    }
    if (!res.ok) throw new Error(method + " " + path + " failed: HTTP " + res.status);
    return res.status === 204 ? null : res.json();
  }
  throw new Error("Rate limit: retry later");
}

async function scan(token, guild) {
  const [channels, roles] = await Promise.all([
    request(token, "/guilds/" + guild + "/channels"),
    request(token, "/guilds/" + guild + "/roles")
  ]);
  const categories = channels.filter(c => c.type === 4);
  const names = new Map(categories.map(c => [c.id, c.name]));
  const supported = channels.filter(c => c.type === 0 || c.type === 2);
  const snapshot = validate({
    version: 1,
    categories: categories.map(c => ({name:c.name})),
    roles: roles.filter(r => !r.managed && r.id !== guild).map(r => ({name:r.name})),
    channels: supported.map(c => ({name:c.name,type:c.type===0?"text":"voice",parent:c.parent_id===null||c.parent_id===undefined?null:names.get(c.parent_id)}))
  });
  return { snapshot, categories, roles };
}

async function preflight(token, guild, roles) {
  const bot = await request(token, "/users/@me");
  const member = await request(token, "/guilds/" + guild + "/members/" + bot.id);
  const ids = new Set([guild, ...member.roles]);
  const permissions = roles.filter(r => ids.has(r.id)).reduce((p,r)=>p|BigInt(r.permissions),0n);
  const required = VIEW | MANAGE_CHANNELS | MANAGE_ROLES;
  if (!(permissions & ADMIN) && (permissions & required) !== required)
    throw new Error("Bot needs View Channels, Manage Channels and Manage Roles in the destination");
  return bot.id;
}

async function restore(token, guild, state, actions) {
  const bot = await preflight(token,guild,state.roles);
  const categories = new Map(state.categories.map(c=>[c.name,c.id]));
  // New channels/categories are private by default. No source permissions are copied.
  const permission_overwrites = [
    {id:guild,type:0,allow:"0",deny:VIEW.toString()},
    {id:bot,type:1,allow:(VIEW|MANAGE_CHANNELS).toString(),deny:"0"}
  ];
  let completed=0;
  try {
    for (const a of actions) {
      if(a.kind==="role") {
        await request(token,"/guilds/"+guild+"/roles","POST",{name:a.name,permissions:"0",mentionable:false});
      } else {
        const body={name:a.name,type:a.kind==="category"?4:a.type==="text"?0:2,permission_overwrites};
        if(a.kind==="channel" && a.parent!==null){
          const id=categories.get(a.parent);
          if(!id)throw new Error("Missing category: "+a.parent);
          body.parent_id=id;
        }
        const created=await request(token,"/guilds/"+guild+"/channels","POST",body);
        if(a.kind==="category")categories.set(a.name,created.id);
      }
      completed++;
      console.log("Created "+a.kind+": "+a.name);
    }
  } catch(error) {
    console.error("Stopped after "+completed+" successful creates. Inspect the server before rerunning; partial changes are possible.");
    throw error;
  }
}

async function main(){
  const [cmd,guild,file,...flags]=process.argv.slice(2);
  if(!["backup","plan","restore"].includes(cmd)||!(/^\d{17,20}$/).test(guild||"")||!file||
     (flags.length!==0 && !(cmd==="restore"&&flags.length===1&&flags[0]==="--apply")))throw new Error(usage);
  const token=process.env.DISCORD_BOT_TOKEN;
  if(!token)throw new Error("Set DISCORD_BOT_TOKEN in the environment; never commit it.");
  if(cmd==="backup"){
    const {snapshot}=await scan(token,guild);
    await writeFile(file,JSON.stringify(snapshot,null,2)+"\n",{flag:"wx",mode:0o600});
    console.log("Snapshot saved. Treat channel/role names as potentially sensitive.");
    return;
  }
  if((await stat(file)).size>1024*1024)throw new Error("Snapshot exceeds 1 MiB");
  const source=validate(JSON.parse(await readFile(file,"utf8")));
  const state=await scan(token,guild);
  const actions=plan(source,state.snapshot);
  console.log(JSON.stringify({destinationGuild:guild,mode:flags.includes("--apply")?"apply":"dry-run",actions},null,2));
  if(!flags.includes("--apply")||!actions.length)return;
  await restore(token,guild,state,actions);
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Unexpected error");process.exitCode=1;});
