'use strict';

// Scope a single microphone request to a click in the current game document.
// Clearing the ticket also invalidates a native prompt during navigation.
function createMicrophonePermission({
  getWindow, getGameURL, dialog, systemPreferences, platform = process.platform, now = Date.now,
}) {
  let ticket;

  function isGame(contents, frame) {
    const win = getWindow();
    const url = getGameURL();
    return Boolean(url && win && !win.isDestroyed() && contents && contents === win.webContents &&
      !contents.isDestroyed() && frame && frame === contents.mainFrame && frame.url === url);
  }

  function arm({ sender, senderFrame }, english) {
    if (ticket?.used || !isGame(sender, senderFrame) || !getWindow().isFocused()) return;
    ticket = { frame: senderFrame, english: english === true, expires: now() + 5000, used: false };
  }

  async function request(contents, details) {
    const click = ticket;
    if (!click || click.used || now() > click.expires || !isGame(contents, click.frame) ||
        !getWindow().isFocused() || details?.isMainFrame !== true ||
        details.requestingUrl !== getGameURL() ||
        !Array.isArray(details.mediaTypes) || details.mediaTypes.length !== 1 ||
        details.mediaTypes[0] !== 'audio') return false;
    const origin = details.securityOrigin;
    if (origin !== undefined && origin !== getGameURL() && origin !== new URL(getGameURL()).origin) return false;
    click.used = true;
    const current = () => ticket === click && isGame(contents, click.frame);
    try {
      const { response } = await dialog.showMessageBox(getWindow(), {
        type: 'question',
        message: click.english ? 'Allow microphone access for this voice chat?' : '允许本次房间语音使用麦克风吗？',
        detail: click.english
          ? 'Other players in this room will hear you. Turn off voice chat or leave the room to stop sharing.'
          : '房间内的其他玩家可以听到你的声音。关闭语音或退出房间即可停止采集。',
        buttons: click.english ? ['Cancel', 'Allow once'] : ['取消', '允许一次'],
        defaultId: 0, cancelId: 0, noLink: true,
      });
      if (response !== 1 || !current()) return false;
      if (platform === 'darwin') {
        if (!await systemPreferences.askForMediaAccess('microphone')) return false;
      } else if (platform === 'win32') {
        const status = systemPreferences.getMediaAccessStatus('microphone');
        if (status === 'denied' || status === 'restricted') return false;
      }
      return current();
    } finally {
      if (ticket === click) ticket = null;
    }
  }

  return { arm, request, reset() { ticket = null; } };
}

module.exports = { createMicrophonePermission };
