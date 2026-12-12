/* Create sheet: the + button in the nav opens a bottom sheet instead of a full page.
   Picking an option starts the Create screen already set up (photo picker open, story mode, poll box, thread box, ...). */
(function () {
  const BIG = [['post', 'pencil-line', 'Post'], ['photo', 'image', 'Photo'], ['video', 'video', 'Video'], ['story', 'circle-plus', 'Story']];
  const SMALL = [['reel', 'clapperboard', 'Reel'], ['thread', 'messages-square', 'Thread'], ['poll', 'list-checks', 'Poll'], ['music', 'music', 'Music']];
  const start = k => {
    closeSheets();
    if (k === 'music') return render('musicUpload');
    window.__startMode = k === 'story' ? 'story' : k === 'reel' ? 'reel' : 'post';
    window.__startPick = k === 'photo' ? 'photo' : k === 'video' || k === 'reel' ? 'video' : k === 'story' ? 'any' : null;
    window.__startThread = k === 'thread'; window.__startPoll = k === 'poll';
    render('create');
  };
  window.openCreateSheet = () => {
    if (!token()) return authOpen('login');
    sheet(`<div class="cr-head"><span></span><h3>Create</h3><button type="button" class="cr-x" id="crX" aria-label="Close">${ico('chevron-down')}</button></div>
      <div class="cr-big">${BIG.map(([k, i, n]) => `<button type="button" class="cr-tile" data-k="${k}">${ico(i)}<span>${n}</span></button>`).join('')}</div>
      <div class="cr-small">${SMALL.map(([k, i, n]) => `<button type="button" class="cr-dot" data-k="${k}"><i>${ico(i)}</i><span>${n}</span></button>`).join('')}</div>`);
    document.querySelectorAll('.cr-tile,.cr-dot').forEach(b => b.onclick = () => start(b.dataset.k));
    $('#crX').onclick = closeSheets;
  };
  /* capture phase so we run before the nav buttons' own handlers */
  document.addEventListener('click', e => {
    const t = e.target.closest && e.target.closest('.tab-item[data-view="create"],.nav-item[data-view="create"],.create-btn');
    if (!t) return; e.preventDefault(); e.stopImmediatePropagation(); window.openCreateSheet();
  }, true);
})();
