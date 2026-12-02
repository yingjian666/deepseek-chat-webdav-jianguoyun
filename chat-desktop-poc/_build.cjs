// 这台机器上的 node 是 Electron 运行时，它的 asar 层会拦截写 app.asar，必须禁用
process.noAsar = true

const os = require('node:os')
const path = require('node:path')
const { build } = require('electron-builder')

// 用脚本自身所在目录，避免写死绝对路径导致换机器 / CI 上找不到项目
const projectDir = __dirname

/*
 * 输出目录必须落在 DSH 工作区之外。
 *
 * 原因（2026-12-01 实测确认）：打包产物里的 resources/app.asar 会被
 * DeepSeek Harness Desktop 主进程通过 Electron 的 asar 层挂载并长期持有句柄
 * （Restart Manager 查询直接指向该进程，与杀毒、Windows 索引服务无关）。
 * 只要目录在工作区里，第二次打包清空 win-unpacked 就会报：
 *   ⨯ remove ...\resources\app.asar: The process cannot access the file
 * 且被挂载的 asar 连所在目录都改名失败（Access denied）。
 *
 * 放到用户目录下（默认 %LOCALAPPDATA%\ChatDesktop\build）后，
 * 同一目录连续多次打包均正常。需要自定义时用 CHATDESKTOP_OUT 覆盖。
 */
const defaultOutput = path.join(
  process.env.LOCALAPPDATA || os.tmpdir(),
  'ChatDesktop',
  'build'
)

build({
  projectDir,
  config: {
    appId: 'com.chatdesktop.app',
    productName: 'ChatDesktop',
    directories: { output: process.env.CHATDESKTOP_OUT || defaultOutput },
    files: [
      'main.cjs',
      'preload.cjs',
      'settings-preload.cjs',
      'settings.html',
      'dist/**',
      'build/**',
      'package.json',
    ],
    win: {
      target: [{ target: 'nsis', arch: ['x64'] }],
      icon: 'build/icon.ico',
      artifactName: 'ChatDesktop-${version}-Setup.${ext}',
      // 无管理员权限时 winCodeSign 解压失败；图标改由 afterPack 里的 rcedit 补
      signAndEditExecutable: false,
    },
    nsis: {
      oneClick: false,
      perMachine: false,
      allowToChangeInstallationDirectory: true,
      createDesktopShortcut: true,
      createStartMenuShortcut: true,
      shortcutName: 'ChatDesktop',
      deleteAppDataOnUninstall: false,
    },
    afterPack: async (context) => {
      const { rcedit } = await import('rcedit')
      const exePath = path.join(context.appOutDir, 'ChatDesktop.exe')
      await rcedit(exePath, { icon: path.join(projectDir, 'build', 'icon.ico') })
      console.log('[afterPack] 已写入 exe 图标')
    },
  },
})
  .then(() => {
    console.log('BUILD DONE')
    process.exit(0)
  })
  .catch((e) => {
    console.error('BUILD FAILED:', e.stack || e)
    process.exit(1)
  })
