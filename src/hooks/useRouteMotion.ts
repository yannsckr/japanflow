import { createElement, useLayoutEffect } from 'react';
import { Outlet } from 'react-router-dom';

// JF MOTION V3 — executa somente após o commit de conteúdo dentro do Suspense.
// Não anima o shell, não remonta a rota, não transforma ancestrais de janelas fixas.
export function RouteMotionOutlet({ pathname, enabled }: { pathname: string; enabled: boolean }) {
  useLayoutEffect(() => {
    if (!enabled) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    if (preference.matches) return;
    const main = document.getElementById('main-content');
    const content = main?.firstElementChild;
    if (!(content instanceof HTMLElement) || typeof content.animate !== 'function') return;

    const animations: Animation[] = [];
    const add = (element: HTMLElement, frames: Keyframe[], duration: number) => {
      animations.push(
        element.animate(frames, {
          duration,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'none',
        })
      );
    };
    // Entrada do conteúdo novo, sem deslocar a página ou atrasar o primeiro clique.
    add(content, [{ opacity: 0.76 }, { opacity: 1 }], 250);
    // Movimento secundário curto, limitado ao cabeçalho visual da seção.
    const heading = content.querySelector<HTMLElement>(
      ':scope > section.jf-diagonal-accent, :scope > div > section.jf-diagonal-accent, :scope > div > header.jf-block'
    );
    if (heading && !['fixed', 'sticky', 'absolute'].includes(getComputedStyle(heading).position)) {
      add(heading, [{ translate: '0 7px' }, { translate: '0 0' }], 300);
    }
    const cancel = () => animations.forEach((animation) => animation.cancel());
    const onPreference = () => {
      if (preference.matches) cancel();
    };
    preference.addEventListener('change', onPreference);
    return () => {
      preference.removeEventListener('change', onPreference);
      cancel();
    };
  }, [pathname, enabled]);
  return createElement(Outlet);
}
