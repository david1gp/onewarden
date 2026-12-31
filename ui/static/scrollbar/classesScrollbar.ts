import { classArr } from "#ui/utils/classArr.js"

export const classesScrollbar = classArr(
  "[scrollbar-width:thin]",
  "[scrollbar-color:var(--color-slate-300)_transparent]",
  "dark:[scrollbar-color:var(--color-slate-700)_transparent]",
  "overscroll-contain",
)
