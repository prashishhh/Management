# WeCan Management for one Mac

The package includes the backend, the setup and recovery console, and a private Python runtime. The business modules are available through the API. A general-purpose staff interface is outside this build.

## Install and enable backups

1. Use the package built for the Mac's architecture. The app declares macOS 13 or later. This is an unsigned development package. Test on a disposable Mac account with no existing office service before using real records. A distribution release still needs signing, notarization and real-device acceptance.
2. Open the package, then open **WeCan Management** in Applications as the office user. Choose **New office** only for a genuinely new installation. For a replacement Mac, choose **Recover**. If existing records are detected, reconnect or recover. The helper keeps an existing database.
3. Choose **Enable** to use [http://wecanmanagement:8000/](http://wecanmanagement:8000/), or **Not now** for [http://127.0.0.1:8000/](http://127.0.0.1:8000/). Enabling asks for administrator approval to add one tagged line to `/etc/hosts`. Both addresses open the same records, and each has its own sign-in. If the easy address does not reach this server, the app says so and opens 127.0.0.1. Offer it again through **Manage → Restart**. Version 1.0.0 used port 80 and a relay. Updating stops the relay and keeps the hosts line. This is a local HTTP service for a trusted single-user Mac.
4. Optionally select dedicated existing folders in iCloud Drive and on a mounted SSD. Grant macOS file access if prompted. Revisit through **Manage → Restart → Backups**.
5. Use the browser tab opened by the app to create the first owner. The one-time setup link expires after 15 minutes. Reopen the app if you lose the link. The Desktop shortcut contains only the service URL.
6. As owner, select **Enable backups**. **Save the displayed recovery code offline, separately from the archives.** You will need it on a replacement Mac. The local scheduler's key is in a user-only file. Someone with access to your Mac account can read it. Never send the code with a backup.
7. Select **Create and verify backup**. Review each destination. Open the backup on an isolated test installation and practise recovery before relying on the system. Check that the expected records, archived attachments and letter numbers are present.

## Recovery

If the database, signing secret or data folder disappears, open the app again to receive a fresh recovery link. On a healthy installation sign in as the owner. Choose a listed backup or import an encrypted `.wcb` file from a trusted source. Enter the original recovery code. Select **Verify and preview**, inspect the date, counts and settings, then type **RESTORE** and confirm. The operation replaces all live records. Sign in again with the restored owner credentials. Save a fresh backup after checking the records.

The server authenticates the encrypted archive, checks its paths, SQLite integrity, foreign keys, document hashes and counts, then runs migrations on a staged copy. It keeps the previous data directory beside the live one as `OfficeManagement.previous-…`. A failed final check rolls back. An interrupted switch is journaled and the server attempts rollback on the next request. Preserve all directories for manual review if the journal cannot be reconciled. No empty database is created automatically.

Allow space for the archive, decrypted staging files, restored records and previous installation. The recovery code cannot be reconstructed from the archive. For lost local state, use a clean installation with a trusted copy and the saved code. Keep previous directories private. They contain readable data and are retained until separately reviewed. Environment overrides for letter numbering take precedence over restored settings.

## Operations

All paths below are relative to `~/Library/Application Support/` for the office account.

| Folder | Contents |
| --- | --- |
| OfficeManagement | Live SQLite, linked media, signing secret and restored numbering configuration |
| OfficeManagementBackups | Verified encrypted snapshots |
| OfficeManagementRecovery | Local recovery key, operation lock, temporary setup token, status, history and restore journal |
| WeCanRuntime | Versioned releases, installation options, update marker and pre-update data copies |

The web service and optional relay restart under LaunchAgents after login. Health is checked every five minutes. The backup agent runs at load and hourly while logged in. It skips unconfigured offices. The first scheduled snapshot of each UTC day is daily. Local automatic retention keeps the last 24 hours, a point per day for 30 days, a point per month for 366 days and at least the newest two. Manual and pre-update snapshots remain pinned. Monitor free space and review retained folders and external copies periodically.

Automatic encrypted copies are due every 24 hours for iCloud Drive and every seven days for SSD. Manual runs attempt both immediately. An unavailable target records a failure with its reason, shown on the Backups page, and is retried on the next run. A successful copy checks the local file bytes. Verify iCloud synchronization separately from another device. External archives are never automatically pruned. Keep at least one verified copy off the Mac.

Open a newer app package and select **Update**. The helper stops services, creates a verified pre-update archive, migrates a separate copy and checks startup. Failure triggers rollback. Reopen after an interrupted update to roll back. **Open current** allows setup or recovery before an upgrade. **Manage → Uninstall** removes services and the managed shortcut, offers removal of the tagged `/etc/hosts` line, and preserves office data, recovery state, backups and releases. Move the app to Trash separately. Logs live under `~/Library/Logs/WeCanManagement/`.

## Development checks

From the project root in a Python 3.13 environment with uv and macOS packaging tools available, run the following.

```sh
pytest -q
python deployment/build.py
python deployment/smoke.py deployment/dist/<built-package>.pkg --serve
```

The last command checks the adjacent SHA-256 file, expands the payload into a temporary directory and exercises first setup, backup, restore, stale sessions and a damaged database with the bundled interpreter. The optional server check needs port 8000 free. Tests simulate LaunchAgent and dialog actions. Validate login startup, restart after a crash, upgrades, uninstall, real SSD removal and iCloud synchronization on a test Mac before deployment.

For development, from `backend/` set `OFFICE_DATA`, `OFFICE_BACKUPS` and `OFFICE_RECOVERY` to **separate absolute directories**. Set `OFFICE_ICLOUD` and `OFFICE_SSD` to optional existing destinations. Use the same paths for every command and process. Stop the service before offline restore. The CLI prompts privately for the code unless using the Mac's local key.

```sh
python office_backup.py setup
python office_backup.py create
python office_backup.py status
python office_backup.py list
python office_backup.py verify /path/to/point.wcb
python office_backup.py restore /path/to/point.wcb --confirm RESTORE
```

For a browser-based development setup, use `python office_backup.py setup-token` only with an uninitialized owner or unavailable office. Append the temporary token as a URL fragment `/#setup=TOKEN` to the loopback address. Treat it as a credential. The packaged helper handles this automatically.
