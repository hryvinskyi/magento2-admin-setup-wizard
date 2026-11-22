/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */
/**
 * The top of the wizard: the wizard's own glyph, the trail of the admin menu that leads to it and its title, as its
 * page configuration names them, the badges the plug-ins registered (in registration order), a link to the advanced
 * settings and Close. It names no feature: the trail and the title are the wizard's declaration, what a badge says
 * comes from its plug-in. A wizard that declares no trail shows its title alone.
 *
 * Both ways out go through the leave guard it is given, which asks before unsaved changes are lost; the advanced
 * settings link stays a real link, so it can be opened in a new tab, which loses nothing. A way out the server sent
 * no address for at the current scope is not shown.
 */
import type { JSX } from 'preact';
import type { LeaveGuard } from '../hooks/use-leave-guard.ts';
export interface FrameHeaderProps {
    /** Asks before leaving with unsaved changes, then leaves. */
    readonly guard: LeaveGuard;
}
export declare function FrameHeader({ guard }: FrameHeaderProps): JSX.Element;
