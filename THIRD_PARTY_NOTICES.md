# Third-Party, Copyright & Trademark Notices

## 1. Scope of Original Code (MIT Licensed)

All files contained in this repository—including `plugin/server/mcp-server.mjs`, `plugin/server/uia-helper.ps1`, `plugin/skills/codex-computer-use/SKILL.md`, `plugin/plugin.json`, `plugin/assets/logo.svg`, `install.ps1`, `uninstall.ps1`, and documentation—are original works licensed under the [MIT License](./LICENSE).

## 2. No Redistribution of OpenAI Software

- **Zero OpenAI proprietary code or binaries are bundled, copied, or redistributed in this repository.**
- Specifically, OpenAI Codex (`codex.exe`), `@oai/sky`, `codex-computer-use.exe`, `codex-computer-use-swift.exe`, and any bundled OpenAI plugins are **NOT** included here.
- At runtime, this bridge dynamically invokes the OpenAI Codex Desktop runtime that the end user has **independently installed on their own Windows computer** (`%LOCALAPPDATA%\OpenAI\Codex\`).
- Users are solely responsible for obtaining OpenAI Codex through official channels and complying with OpenAI's Terms of Use, Usage Policies, and applicable license terms.

## 3. Windows Platform APIs

`plugin/server/uia-helper.ps1` uses standard, publicly documented Microsoft Windows APIs (`UIAutomationClient`, `UIAutomationTypes`, `System.Drawing`, `user32.dll`, `dwmapi.dll`) shipped with Microsoft Windows and .NET Framework.

## 4. Non-Modification & Security Boundaries

- This project does **not** patch, crack, reverse-patch, or modify any OpenAI Codex or Google Antigravity installation files.
- This project does **not** bypass Windows User Interface Privilege Isolation (UIPI), UAC, or Codex's app-approval checks.

## 5. Trademarks & Non-Affiliation

This is an independent, community-built integration project and is **not affiliated with, endorsed by, sponsored by, or officially connected to OpenAI, Google, or Microsoft**.

- **OpenAI**, **ChatGPT**, and **Codex** are trademarks or registered trademarks of OpenAI, Inc.
- **Google** and **Antigravity** are trademarks of Google LLC.
- **Microsoft** and **Windows** are registered trademarks of Microsoft Corporation.
