/* Original, self-contained line icons. No external fonts or network requests. */
(function(root){
'use strict';
const paths={
 home:'<path d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2m-8 4h2m4 0h2"/>',
 objects:'<path d="M3 21h18M5 21V5l10-2v18M15 10h4v11M8 8h3m-3 4h3m-3 4h3"/>',
 jobs:'<rect x="5" y="5" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1"/><path d="m8 12 2 2 4-4m-6 8h8"/>',
 meters:'<rect x="4" y="3" width="16" height="18" rx="3"/><rect x="7" y="6" width="10" height="5" rx="1"/><path d="m13 13-3 4h4l-2 2"/>',
 team:'<path d="M4 5h16v13H9l-5 4zm8 4v3m0 3h.01"/>',
 map:'<path d="M12 22s7-6.2 7-13a7 7 0 1 0-14 0c0 6.8 7 13 7 13z"/><circle cx="12" cy="9" r="2.5"/>',
 materials:'<path d="m3 7 9-4 9 4v10l-9 4-9-4zm0 0 9 4 9-4m-9 4v10M7.5 5l9 4"/>',
 email:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 7 9-7"/>',
 company:'<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12c5 3 13 3 18 0m-9 1v3"/>',
 settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="8" cy="6" r="2" fill="var(--icon-bg, currentColor)"/><circle cx="16" cy="12" r="2" fill="var(--icon-bg, currentColor)"/><circle cx="10" cy="18" r="2" fill="var(--icon-bg, currentColor)"/>',
 more:'<circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/>',
 chat:'<path d="M20 11.5a8 8 0 0 1-8 8 9 9 0 0 1-3-.5L4 21l1.5-5A8 8 0 1 1 20 11.5Z"/><path d="M8 10h8m-8 4h5"/>',
 profile:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 report:'<path d="M12 5v14M5 12h14"/>',
 install:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>',
 group:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a5 5 0 0 1 4 5v1"/>'
};
root.NavIcons={icon:key=>'<svg class="nav-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+(paths[key]||paths.more)+'</svg>'};
})(typeof window==='undefined'?globalThis:window);
