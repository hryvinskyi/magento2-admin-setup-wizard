/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
import type { Session } from '../../application/session.ts';
export interface SessionBinding {
    readonly session: Session;
    /** Changes whenever the session is renewed. */
    readonly revision: number;
    /** Asks the server for the session valid now: true once renewed, false while it is still not valid. */
    renew(): Promise<boolean>;
}
export declare function useSession(): SessionBinding;
