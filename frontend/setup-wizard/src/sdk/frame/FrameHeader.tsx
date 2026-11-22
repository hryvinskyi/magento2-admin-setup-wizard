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
import { usePageLinks } from '../hooks/use-page-links.ts';
import { useT, useWizardIdentity } from '../hooks/use-runtime.ts';
import { useHeaderBadges } from '../hooks/use-slots.ts';
import { Badge } from '@hryvinskyi/admin-ui';
import { Icon } from '@hryvinskyi/admin-ui';

export interface FrameHeaderProps {
    /** Asks before leaving with unsaved changes, then leaves. */
    readonly guard: LeaveGuard;
}

/** What stands between two places of the trail. */
const TRAIL_SEPARATOR = ' › ';

/** A plain click on a link; anything else (a new tab, a download) is left to the browser. */
const isPlainClick = (event: MouseEvent): boolean =>
    event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

export function FrameHeader({ guard }: FrameHeaderProps): JSX.Element {
    const { t } = useT();
    const wizard = useWizardIdentity();
    const { advanced, close } = usePageLinks();
    const badges = useHeaderBadges();
    return (
        <div class="admin-setup-wizard-header">
            <div class="admin-setup-wizard-header__brand">
                {wizard.icon === '' ? null : (
                    <span class="admin-setup-wizard-header__tile"><Icon name={wizard.icon} size={26} /></span>
                )}
                <div class="admin-setup-wizard-header__name">
                    {wizard.breadcrumbs.length === 0 ? null : (
                        <p class="admin-setup-wizard-header__trail">{wizard.breadcrumbs.join(TRAIL_SEPARATOR)}</p>
                    )}
                    <h1 class="admin-setup-wizard-header__title">{wizard.title}</h1>
                </div>
            </div>
            <div class="admin-setup-wizard-header__actions">
                {badges.map((badge) => <Badge key={badge.position} variant={badge.variant}>{badge.text}</Badge>)}
                {advanced === null ? null : (
                    <a
                        class="hui-button hui-button--quiet hui-button--anchor"
                        href={advanced}
                        onClick={(event) => {
                            if (isPlainClick(event)) {
                                event.preventDefault();
                                guard.leave(advanced);
                            }
                        }}
                    >
                        <Icon name="tune" size={18} />
                        {t('frame.action.advanced')}
                    </a>
                )}
                {close === null ? null : (
                    <button
                        type="button"
                        class="admin-setup-wizard-close"
                        aria-label={t('frame.action.close')}
                        onClick={() => guard.leave(close)}
                    >
                        <Icon name="close" size={22} />
                    </button>
                )}
            </div>
        </div>
    );
}
