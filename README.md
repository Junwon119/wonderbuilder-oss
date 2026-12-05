# WonderBuilder OSS

Experimental open-source Discord server structure backup and restore CLI.

**Status: early development.** The planning logic has basic unit checks; live Discord integration has not yet been validated. Use a disposable test server first. No affiliation with Discord or OpenAI is implied.

## Features and safety

- Export category names, text/voice channel names and parent categories, and unmanaged role names to a local JSON snapshot.
- Preview missing resources before creation. Restore is a dry run unless `--apply` is explicitly supplied.
- Never deletes or edits existing resources. Creates roles with no permissions; new channels and categories deny View Channel to @everyone by default and permit the bot. Server administrators can still access them.
- Reject ambiguous duplicate names rather than guessing. No messages, member data, tokens, role assignments, or payment information are exported.
- **Not a full backup:** no permission restoration, topics, ordering, role colors/permissions, threads, forums, or message history. A failed run can leave partially created resources; review before retrying. No rollback or concurrency lock yet.

## Quick start

Requires Node.js 22+ (no third-party runtime dependencies). Create a bot in the Discord Developer Portal, install it only on servers you administer, and use the minimum required permissions. For restore the bot needs View Channels, Manage Channels and Manage Roles. Never use a personal account token. Set the bot token in your environment.

```sh
# Set DISCORD_BOT_TOKEN privately in your shell.
node src/cli.mjs backup SOURCE_GUILD_ID snapshot.json
node src/cli.mjs plan DESTINATION_GUILD_ID snapshot.json
node src/cli.mjs restore DESTINATION_GUILD_ID snapshot.json --apply
npm test
```

The backup command refuses to overwrite an existing file. Keep snapshots private: resource names may contain sensitive information. Review the plan and check the destination guild ID before applying. Do not run concurrent restores.

## 한국어

디스코드 서버의 카테고리·텍스트/음성 채널·역할 이름을 로컬 JSON으로 백업하고, 다른 서버에 누락된 구조를 생성하는 실험용 CLI입니다. 기본 복원은 미리보기이며, 실제 생성은 `--apply`를 명시해야 합니다. 기존 채널이나 역할은 삭제하거나 수정하지 않습니다. 신규 채널은 기본적으로 비공개로 생성하고, 신규 역할에는 권한을 부여하지 않습니다. 기존 권한이나 메시지 등을 복원하는 완전한 백업 도구가 아닙니다.

실제 Discord 서버 연동은 아직 검증되지 않았으므로 테스트 서버에서 먼저 사용하세요. 상업용 WonderBuilder의 AI·결제·운영 데이터는 포함하지 않습니다.

## Contributing

Please report reproducible issues without tokens, private snapshots, or personal information. Run `npm test` before proposing changes. See SECURITY.md for security reporting guidance.

## License

MIT — see LICENSE.
