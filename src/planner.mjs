function key(channel){return JSON.stringify([channel.type,channel.parent,channel.name]);}

function unique(items,makeKey,label){const map=new Map();for(const item of items){const k=makeKey(item);if(map.has(k))throw new Error("Ambiguous duplicate "+label+": "+k);map.set(k,item);}return map;}

function validate(data){
  if(!data||data.version!==1||!Array.isArray(data.categories)||!Array.isArray(data.channels)||!Array.isArray(data.roles))throw new Error("Unsupported snapshot format");
  const name=(value)=>typeof value==="string"&&value.trim().length>0&&value.length<=100&&!/[\u0000-\u001f\u007f]/.test(value);
  if(data.categories.length+data.channels.length>500||data.roles.length>250)throw new Error("Snapshot exceeds resource limits");
  for(const c of data.categories)if(!c||!name(c.name))throw new Error("Invalid category");
  const categories=unique(data.categories,c=>c.name,"category");
  for(const r of data.roles)if(!r||!name(r.name)||r.name==="@everyone")throw new Error("Invalid role");
  unique(data.roles,r=>r.name,"role");
  for(const c of data.channels)if(!c||!name(c.name)||!["text","voice"].includes(c.type)||!(c.parent===null||categories.has(c.parent)))throw new Error("Invalid channel or missing parent");
  unique(data.channels,key,"channel");
  return {version:1,categories:data.categories.map(c=>({name:c.name})),roles:data.roles.map(r=>({name:r.name})),channels:data.channels.map(c=>({name:c.name,type:c.type,parent:c.parent}))};
}

function plan(source,target){
  const a=validate(source),b=validate(target);
  const categories=new Set(b.categories.map(x=>x.name)),roles=new Set(b.roles.map(x=>x.name)),channels=new Set(b.channels.map(key));
  return [...a.categories.filter(x=>!categories.has(x.name)).map(x=>({kind:"category",...x})),...a.roles.filter(x=>!roles.has(x.name)).map(x=>({kind:"role",...x})),...a.channels.filter(x=>!channels.has(key(x))).map(x=>({kind:"channel",...x}))];
}

export { validate, plan, key };
