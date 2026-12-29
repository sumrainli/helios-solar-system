import { $ } from '../core/utils';
import { state } from '../core/state';
import { viewLink } from './views';
import { closeTimePanel } from './time';
import './explorer.css';

export const lab = () => $<HTMLDialogElement>('explorer');
const onOpen: Record<string, () => void> = {};

export function addPage(id: string, label: string, content: string, refresh: () => void = () => {}) {
  $('labTabs').insertAdjacentHTML('beforeend', `<button data-page="${id}">${label}</button>`);
  lab()
    .querySelector('.lab-body')!
    .insertAdjacentHTML('beforeend', `<section hidden id="${id}">${content}</section>`);
  onOpen[id] = refresh;
}

let page = 'settings';
export function openPage(id: string) {
  closeTimePanel();
  page = id;
  if (!lab().open) lab().showModal();
  lab()
    .querySelectorAll<HTMLElement>('.lab-body > section')
    .forEach((el) => (el.hidden = el.id !== page));
  lab()
    .querySelectorAll<HTMLElement>('[data-page]')
    .forEach((b) => {
      b.setAttribute('aria-pressed', String(page === b.dataset.page));
      if (page === b.dataset.page) b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  lab().querySelector('.lab-body')!.scrollTop = 0;
  onOpen[page]?.();
}

export function initExplorer() {
  $('exploreBtn').onclick = () => openPage(page);
  $('labClose').onclick = () => lab().close();
  lab().onclick = (e) => {
    if (e.target !== lab()) return;
    const r = lab().getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) lab().close();
  };
  $('labTabs').onclick = (event) => {
    const id = (event.target as HTMLElement).dataset.page;
    if (id) openPage(id);
  };
  onOpen.settings = () => {
    const copy = $<HTMLButtonElement>('copyView');
    const input = $<HTMLInputElement>('viewUrl');
    const sync = () => {
      if (!lab().open || page !== 'settings') return;
      copy.disabled = !!state.flying;
      input.value = state.flying ? '镜头移动中，停稳后可复制' : viewLink();
      if (state.flying) window.setTimeout(sync, 250);
    };
    sync();
    $('copyView').textContent = '复制链接';
  };
  $('copyView').onclick = async () => {
    if (state.flying) return;
    const input = $<HTMLInputElement>('viewUrl');
    input.value = viewLink();
    try {
      await navigator.clipboard.writeText(input.value);
      $('copyView').textContent = '已复制';
    } catch {
      input.select();
      $('copyView').textContent = '请手动复制';
    }
  };
  const mark = $<HTMLInputElement>('watermark');
  try {
    mark.checked = localStorage.getItem('helios-mark') === 'yes';
  } catch {}
  mark.onchange = () => {
    try {
      localStorage.setItem('helios-mark', mark.checked ? 'yes' : 'no');
    } catch {}
  };
}
