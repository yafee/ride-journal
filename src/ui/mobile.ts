const thumbnails = import.meta.glob<string>('../assets/themes/*.jpg', {
  eager: true, query: '?inline', import: 'default',
});

export function mobileViewport() {
  return window.matchMedia?.('(max-width: 980px)');
}

/** 复用页面原有控件，切换布局时不重建画布、文件输入框或相册保存按钮。 */
export function mountMobile(viewport: MediaQueryList, miniTool: boolean) {
  const app = document.querySelector<HTMLElement>('#app')!;
  const get = <T extends HTMLElement = HTMLElement>(selector: string) => app.querySelector<T>(selector)!;
  const header = get('#mobile-header');
  const right = get('.side.right');
  const tools = get('#mobile-tools');
  const artTool = get<HTMLButtonElement>('[data-tool="art"]');
  const buttons = tools.querySelectorAll<HTMLButtonElement>('button:not([data-tool="background"])');
  const background = get<HTMLButtonElement>('[data-tool="background"]');
  const bgInput = get<HTMLInputElement>('#bg-input');
  const bgClear = get<HTMLButtonElement>('#bg-clear');
  const bgRow = get('#background-settings .row');
  const sections = right.querySelectorAll<HTMLElement>('[data-panel]');
  const dialog = get<HTMLDialogElement>('#import-dialog');
  const opener = get<HTMLButtonElement>('#open-import');
  const message = get('#message');
  const save = get<HTMLButtonElement>('#export-btn');
  const card = get<HTMLCanvasElement>('#card');
  const empty = get('#empty');
  const series = get('#series-seg');
  const grid = get('#illustration-seg');
  const artOff = get<HTMLButtonElement>('#art-off');
  const artHeading = get('.art-heading');
  let active = 'theme';
  let timer: number | undefined;

  function centerArt() {
    const selected = grid.querySelector<HTMLElement>('[aria-pressed=true]');
    grid.scrollLeft = selected ? selected.offsetLeft + (selected.offsetWidth - grid.clientWidth) / 2 : 0;
  }

  function selectPanel(name: string) {
    active = name;
    right.classList.toggle('collapsed', !name);
    for (const section of sections) section.classList.toggle('selected', section.dataset.panel === name);
    for (const button of buttons) {
      const selected = button.dataset.tool === name;
      button.setAttribute('aria-pressed', String(selected));
      if (selected) get('#panel-heading b').textContent = button.textContent;
    }
    right.scrollTop = 0;
    if (name === 'art') centerArt();
  }

  for (const button of buttons) {
    const name = button.dataset.tool!;
    button.onclick = () => selectPanel(name === active ? '' : name);
  }
  background.onclick = () => bgInput.click();
  get('#collapse-panel').onclick = () => selectPanel('');
  series.addEventListener('click', () => {
    if (viewport.matches) centerArt();
  });

  function zoom(on: boolean) {
    app.classList.toggle('expanded', on);
    if (viewport.matches) card.setAttribute('aria-label', on ? '返回编辑' : '放大预览');
  }

  card.onclick = () => {
    if (viewport.matches) zoom(!app.classList.contains('expanded'));
  };
  card.addEventListener('keydown', event => {
    if (!viewport.matches || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    if (!event.repeat) card.click();
  });
  document.addEventListener('keydown', event => {
    if (!viewport.matches || event.key !== 'Escape') return;
    if (dialog.hasAttribute('open')) closeImport();
    else if (app.classList.contains('expanded')) zoom(false);
    else selectPanel('');
  });

  function closeImport() {
    if (!dialog.hasAttribute('open')) return;
    if (dialog.close) dialog.close();
    else dialog.removeAttribute('open');
    message.classList.add('dismissed');
    app.append(message);
    opener.focus();
  }

  function openImport() {
    if (!viewport.matches || dialog.hasAttribute('open')) return;
    zoom(false);
    dialog.append(message);
    if (dialog.showModal) dialog.showModal();
    else dialog.setAttribute('open', '');
  }

  opener.onclick = empty.onclick = openImport;
  if (!miniTool) {
    const drop = get('#dropzone');
    drop.addEventListener('keydown', event => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      get('#file-input').click();
    });
  }
  get('#close-import').onclick = closeImport;
  dialog.addEventListener('cancel', event => { event.preventDefault(); closeImport(); });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) closeImport();
  });

  // 页面和小工具相册共用这条状态消息。弹框内的错误保留到下一次操作。
  new MutationObserver(() => {
    clearTimeout(timer);
    if (!viewport.matches || !message.textContent || message.classList.contains('loaded')) return;
    message.classList.remove('dismissed');
    if (!dialog.hasAttribute('open')) timer = window.setTimeout(() => message.classList.add('dismissed'), 4500);
  }).observe(message, { childList: true });

  function fitViewport() {
    if (!viewport.matches) return;
    const height = window.visualViewport?.height ?? window.innerHeight;
    document.body.style.height = Math.round(height) + 'px';
    app.classList.toggle('short', height < 510);
  }

  function layout() {
    const mobile = viewport.matches;
    closeImport();
    zoom(false);
    document.body.classList.toggle('mobile', mobile);
    const upload = get(miniTool ? '.track-import' : '#dropzone');
    const sample = get('#sample-btn');
    if (mobile) {
      card.setAttribute('role', 'button');
      card.tabIndex = 0;
      dialog.append(upload, sample);
      app.append(message);
      header.append(save);
      tools.append(bgClear);
      series.prepend(artOff);
      for (const btn of get('#theme-seg').querySelectorAll('button')) {
        if (btn.querySelector('img')) continue;
        const img = new Image();
        img.alt = '';
        img.src = thumbnails['../assets/themes/' + btn.dataset.theme + '.jpg'];
        btn.prepend(img);
      }
      selectPanel(active);
      fitViewport();
    } else {
      card.removeAttribute('role');
      card.removeAttribute('tabindex');
      card.removeAttribute('aria-label');
      get('#ride-info').before(upload, sample, message);
      right.append(save);
      bgRow.append(bgClear);
      artHeading.append(artOff);
      document.body.style.removeProperty('height');
    }
    if (!miniTool) {
      upload.tabIndex = mobile ? 0 : -1;
      if (mobile) upload.setAttribute('role', 'button');
      else upload.removeAttribute('role');
      get('.drop-title').textContent = mobile ? '选择 GPX 或 FIT 文件' : '拖入文件，或点击选择';
      get('.drop-hint').textContent = mobile ? '仅在本机处理，文件不会上传' : '支持 .gpx 和 .fit，文件不会上传';
      save.textContent = mobile ? '导出' : '导出 PNG';
      save.title = '导出 PNG';
    }
    if (mobile) empty.textContent = '点击导入骑行记录';
    else empty.textContent = (miniTool ? '导入轨迹文本' : '导入文件') + '或载入示例后，在这里预览卡片';
  }

  viewport.addListener(layout);
  window.addEventListener('resize', fitViewport);
  window.visualViewport?.addEventListener('resize', fitViewport);
  if (viewport.matches) layout();
  else selectPanel(active);

  return {
    closeImport,
    showArtTool(available: boolean) {
      artTool.hidden = !available;
      if (!available && active === 'art') selectPanel('theme');
    },
  };
}
