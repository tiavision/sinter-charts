export interface Month { month: string; visits: number; signups: number; goal: number; cost: number }
export interface Browser { name: string; visits: number }
/** a page's size in kB and its load time in ms */
export interface Page { page: string; team: string; size: number; time: number; visits: number }
export interface Build { day: string; seconds: number }
export interface Sale { day: string; orders: number }
