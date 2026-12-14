export const isMobileHosting = import.meta.env.VITE_JAPANFLOW_MOBILE_HOSTING === 'true';

export const mobileWebHomePath = isMobileHosting ? '/' : '/mobile';
