# discord-age-bypass-vencordplugin

Bypasses forced age verification by using vencord plugin

## HUUUUUUUUUUGE thanks to for making this possible

- [helloyanis](https://github.com/helloyanis/age-verification-bypass) - extension part, made it bypass the whole site
- [etsycom](https://github.com/etsycom/Discord-Age-Verification-Bypass) - found that spoofing an old discord version stops messages from being blocked
- [sudimell](https://github.com/Sudimell) - plugin port

**install**

needs node 22+, a vencord source checkout and `pnpm install` in it

<details>
<summary>windows</summary>

1. `git clone https://github.com/Vendicated/Vencord.git C:\Vencord`
2. `cd /d C:\Vencord` and `pnpm install`
3. run `installer\INSTALL.cmd` and give it `C:\Vencord`

undo with `installer\UNINSTALL.cmd`

</details>

<details>
<summary>macos</summary>

1. `git clone https://github.com/Vendicated/Vencord.git ~/Vencord`
2. `cd ~/Vencord` and `pnpm install`
3. `cp -R <this repo>/plugin/ageVerificationBypass src/userplugins/`
4. `pnpm build --disable-updater`
5. close discord fully
6. back up `~/Library/Application Support/Vencord/dist`
7. copy `dist/` over `~/Library/Application Support/Vencord/dist`
8. open discord

</details>

<details>
<summary>linux</summary>

1. `git clone https://github.com/Vendicated/Vencord.git ~/Vencord`
2. `cd ~/Vencord` and `pnpm install`
3. `cp -R <this repo>/plugin/ageVerificationBypass src/userplugins/`
4. `pnpm build --disable-updater`
5. close discord fully
6. back up `${XDG_CONFIG_HOME:-~/.config}/Vencord/dist`
7. copy `dist/` over `${XDG_CONFIG_HOME:-~/.config}/Vencord/dist`
8. open discord

</details>

after any of these: settings - vencord - plugins - turn on `AgeVerificationBypass`, then restart discord

**settings**

- `spoofClientBuild` - old client build, part 1 of the bypass
- `spoofMode` - `packets` (latest client, 6k only on age gated stuff) or `forced` (whole client as 6k)
- `spoofAgeStatus` - adult status, part 2
- `checkUpdates` - check for updates on start
- `vencordSource` - only needed if the updater cant find your vencord source

the spoof settings need restart

**updates**

the update window downloads the release, builds vencord and restarts discord. it keeps backups and your settings. needs windows, a vencord source checkout and pnpm. you can turn checks off in the window or settings.

**breaks**

- 🇬🇧 🇦🇺 🇧🇷 - dont work with the bypass, need vpn
- stage talk
- `forced` mode can make newer stuff act up

**support the author**

contact me or throw a coin

[![email me!](https://img.shields.io/badge/email_me%21-sudimell%40proton.me-6750A4?logo=protonmail&logoColor=white)](mailto:sudimell@proton.me)
[![My telegram!](https://img.shields.io/badge/My_telegram%21-%40sudimell-625B71?logo=telegram&logoColor=white)](https://t.me/sudimell)

- USD TRC20 `TJ2SVJfqcEhrEqLi1hf8CWtfScVXAmnQa6`
- USD TON `UQBrO7kY3NS7544EO-haFvjYtKBN_7pXFDfD0wDqDN56k_fw`
- USD Solana `E4Eip8JK7bSrHv2fSExtPHVJurVvu6PfwbJUXxgYiGc4`

mit

<sub>btw yes, i maybe can use ai in my project since IM HELLA LAZY sometimes, blame me or whatever u gonna do, but idc abt that so keep cryin if ya mad abt ai</sub>
