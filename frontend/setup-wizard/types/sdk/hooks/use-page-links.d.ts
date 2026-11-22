/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
export interface PageLinks {
    /** The advanced settings page at the current scope. */
    readonly advanced: string | null;
    /** Where Close leads at the current scope. */
    readonly close: string | null;
}
export declare function usePageLinks(): PageLinks;
