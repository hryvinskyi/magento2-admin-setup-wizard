<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\WizardContributionInterface;

/**
 * The frame's own part of every wizard's page: the wording of the shell every wizard shares, the frame's stylesheet,
 * and the SDK every step plug-in imports by bare specifier
 *
 * The admin UI kit and the UI library are the page host's: it puts them first in every island page's import map, and
 * the kit's components word themselves through the kit's own phrases, which the host prints.
 *
 * The merger adds it to every wizard's page ahead of the registered contributions; it is not an item of the pool, so
 * no declaration can leave it out. The phrases are translated each time they are read, into the locale of the request
 * reading them. The shell adds no plug-in and keeps no extension data.
 */
class FrameContribution implements WizardContributionInterface
{
    /**
     * The phrase the page shows while the frame loads, and to a browser that runs no script
     */
    public const LOADING_PHRASE = 'frame.loading';

    /**
     * The phrase the page shows when the frame cannot start
     */
    public const FAILED_PHRASE = 'frame.failed';

    /**
     * The frame's stylesheet, linked before every contributed one so a plug-in's rules override the frame's by order
     */
    public const STYLESHEET = 'Hryvinskyi_AdminSetupWizard::css/wizard.css';

    /**
     * The module the frame and every step plug-in import by bare specifier and never bundle, so a page holds one copy
     * of it: the SDK
     */
    public const IMPORTS = [
        '@hryvinskyi/admin-setup-wizard' => 'Hryvinskyi_AdminSetupWizard::js/wizard/sdk.js',
    ];

    /**
     * @inheritDoc
     *
     * @phpstan-impure The answer follows the locale active when it is read
     */
    public function getPhrases(): array
    {
        return [
            self::LOADING_PHRASE => (string) __('Loading the setup wizard…'),
            self::FAILED_PHRASE => (string) __(
                'The setup wizard could not start. Reload the page, or use the advanced settings.'
            ),
            'frame.step.failed' => (string) __(
                'This step could not be shown. The other steps still work; reload the page to try again.'
            ),
            'frame.step.counter' => (string) __('Step %1 of %2'),
            'frame.step.status.todo' => (string) __('To do'),
            'frame.step.status.current' => (string) __('In progress'),
            'frame.step.status.current_attention' => (string) __('In progress · needs attention'),
            'frame.step.status.attention' => (string) __('Needs attention'),
            'frame.step.status.done' => (string) __('Done'),
            'frame.step.status.skipped' => (string) __('Skipped'),
            'frame.step.review.title' => (string) __('Review and save'),
            'frame.step.review.intro' => (string) __('Nothing reaches the store until you click Save all.'),
            'frame.stepper.label' => (string) __('Setup steps'),
            'frame.stepper.progress' => (string) __('Progress'),
            'frame.stepper.progress_count' => (string) __('%1 of %2'),
            'frame.action.continue' => (string) __('Continue'),
            'frame.action.back' => (string) __('Back'),
            'frame.action.skip' => (string) __('Skip this step'),
            'frame.action.save_all' => (string) __('Save all'),
            'frame.action.saving' => (string) __('Saving…'),
            'frame.action.close' => (string) __('Close'),
            'frame.action.advanced' => (string) __('Advanced settings'),
            'frame.action.override' => (string) __('Override here'),
            'frame.action.inherit' => (string) __('Use inherited value'),
            'frame.action.retry' => (string) __('Retry'),
            'frame.action.retrying' => (string) __('Checking your session…'),
            'frame.action.go_to_step' => (string) __('Go to step %1'),
            'frame.footer.unsaved.one' => (string) __('%1 unsaved change'),
            'frame.footer.unsaved.other' => (string) __('%1 unsaved changes'),
            'frame.footer.unsaved_note' => (string) __('saved with Save all in the last step'),
            'frame.footer.none' => (string) __('No unsaved changes'),
            'frame.footer.all_saved' => (string) __('All changes saved'),
            'frame.leave.confirm' => (string) __('You have unsaved changes. Leave the setup wizard and lose them?'),
            'frame.scope.label' => (string) __('Scope'),
            'frame.scope.default' => (string) __('Default · All websites'),
            'frame.scope.website' => (string) __('Website · %1'),
            'frame.scope.store' => (string) __('Store view · %1'),
            'frame.scope.default.applies' => (string) __(
                'Applies to all websites and store views that do not override it.'
            ),
            'frame.scope.website.applies' => (string) __(
                'Applies to the %1 website and its store views that do not override it.'
            ),
            'frame.scope.store.applies' => (string) __(
                'Applies to the %1 store view only. Nothing inherits from it.'
            ),
            'frame.origin.inherited' => (string) __('Inherited from %1'),
            'frame.origin.default' => (string) __('Default · used by every website'),
            'frame.origin.website' => (string) __('Set for this website'),
            'frame.origin.store' => (string) __('Set for this store view'),
            'frame.origin.built_in' => (string) __('Built-in default · used by every website'),
            'frame.origin.inherited_built_in' => (string) __('Inherited from the built-in default'),
            'frame.origin.source.built_in' => (string) __('the built-in default'),
            'frame.origin.overridden.one' => (string) __('Default · %2 overrides'),
            'frame.origin.overridden.other' => (string) __('Default · %2 override'),
            'frame.origin.reach.website' => (string) __('Website setting — switch scope to %1'),
            'frame.origin.reach.default' => (string) __('Default setting — switch scope to Default'),
            'frame.origin.explain.inherited' => (string) __(
                'Inherited from %1, so it cannot be changed for %2 until you override it.'
            ),
            'frame.field.reach.default' => (string) __('Default'),
            'frame.field.reach.website' => (string) __('Website'),
            'frame.field.reach.store' => (string) __('Store view'),
            'frame.error.required' => (string) __('Enter a value.'),
            'frame.error.format' => (string) __('This value does not have the expected format.'),
            'frame.error.range' => (string) __('This value is outside the allowed range.'),
            'frame.review.nothing.title' => (string) __('Nothing to save'),
            'frame.review.nothing.text' => (string) __(
                'Every setting matches what is stored. Go back to a step to change something.'
            ),
            'frame.review.changes' => (string) __('Changes'),
            'frame.review.column.setting' => (string) __('Setting'),
            'frame.review.column.current' => (string) __('Current'),
            'frame.review.column.new' => (string) __('New'),
            'frame.review.group' => (string) __('Step %1 · %2'),
            'frame.review.group.other' => (string) __('Other settings'),
            'frame.review.empty' => (string) __('Empty'),
            'frame.review.flag.yes' => (string) __('Yes'),
            'frame.review.flag.no' => (string) __('No'),
            'frame.review.built_in' => (string) __('Built-in default'),
            'frame.review.inherited_value' => (string) __('%1: %2'),
            'frame.review.secret' => (string) __('•••••••• (encrypted)'),
            'frame.review.secret.replace' => (string) __('Will be replaced'),
            'frame.review.count' => (string) __('%1 · %2'),
            'frame.review.scopes.one' => (string) __('%1 scope'),
            'frame.review.scopes.other' => (string) __('%1 scopes'),
            'frame.review.saved' => (string) __('Saved'),
            'frame.review.failed' => (string) __('Not saved'),
            'frame.review.discard' => (string) __('Discard'),
            'frame.review.discard_row' => (string) __('Discard the change of %1 at %2'),
            'frame.review.discard_row.unscoped' => (string) __('Discard the change of %1'),
            'frame.review.discard_all' => (string) __('Discard all'),
            'frame.review.discard_all.confirm' => (string) __('Discard every unsaved change?'),
            'frame.review.discard_all.yes' => (string) __('Discard all changes'),
            'frame.review.discard_all.no' => (string) __('Keep them'),
            'frame.review.blocked' => (string) __('Fix these steps before saving:'),
            'frame.review.blocked.item' => (string) __('%1 at %2'),
            'frame.changes.one' => (string) __('%1 change'),
            'frame.changes.other' => (string) __('%1 changes'),
            'frame.review.outcome.locked' => (string) __('Not saved: this value is locked at this scope.'),
            'frame.review.outcome.error' => (string) __('Not saved: the store could not save this change.'),
            'frame.review.outcome.expired' => (string) __('Not sent: your admin session had ended.'),
            'frame.review.outcome.forbidden' => (string) __('Not sent: your role may not change it.'),
            'frame.review.outcome.rejected' => (string) __('Not sent: the store refused the request.'),
            'frame.review.outcome.timeout' => (string) __(
                'No answer in time: the store may have saved it. Save again to be sure.'
            ),
            'frame.review.outcome.network' => (string) __('Not sent: the store could not be reached.'),
            'frame.review.outcome.server' => (string) __('Not saved: the store could not complete the request.'),
            'frame.review.outcome.held' => (string) __(
                'Not saved: an earlier change was not saved. Save again once it is.'
            ),
            'frame.save.none' => (string) __('No change was saved. See the marked rows.'),
            'frame.save.partial' => (string) __(
                '%1 of %2 changes were saved. %3 could not be saved — see the marked rows.'
            ),
            'frame.success.text' => (string) __(
                'Saved as ordinary configuration settings. You can change them later in Advanced settings.'
            ),
            'frame.success.count.one' => (string) __('%1 setting saved'),
            'frame.success.count.other' => (string) __('%1 settings saved'),
            'frame.success.fact.changes' => (string) __('Changes saved'),
            'frame.success.fact.scopes' => (string) __('Scopes'),
            'frame.success.scopes.none' => (string) __('—'),
            'frame.request.expired' => (string) __(
                'Your admin session has ended. Sign in again in another tab, then retry; your changes are kept.'
            ),
            'frame.request.forbidden' => (string) __('Your role may not change these settings.'),
            'frame.request.rejected' => (string) __('The store refused the request. Your changes are kept.'),
            'frame.request.timeout' => (string) __(
                'The store took too long to answer. Your changes are kept; try again.'
            ),
            'frame.request.network' => (string) __(
                'The store could not be reached. Your changes are kept; try again.'
            ),
            'frame.request.server' => (string) __(
                'The store could not complete the request. Your changes are kept; try again.'
            ),
        ];
    }

    /**
     * @inheritDoc
     */
    public function getPlugins(): array
    {
        return [];
    }

    /**
     * @inheritDoc
     */
    public function getImports(): array
    {
        return self::IMPORTS;
    }

    /**
     * @inheritDoc
     */
    public function getStyles(): array
    {
        return [self::STYLESHEET];
    }

    /**
     * @inheritDoc
     */
    public function getExtensionData(): array
    {
        return [];
    }
}
