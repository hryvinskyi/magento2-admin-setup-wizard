<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidWizardRequestException;

/**
 * Saves the setting changes a person collected in a wizard, exactly as the configuration page would save them
 *
 * A change sets a setting's value at a scope (`op` `set`, with its `value`) or removes the scope's own value so the
 * scope inherits it (`op` `inherit`).
 *
 * - The request is checked whole before anything is written. An unknown wizard, setting or scope, a scope outside the
 *   wizard's reach or the setting's, an `inherit` at the default scope, a value the setting's kind refuses, one setting
 *   changed twice at one scope, a wizard the signed-in user may not open, or a setting whose configuration section the
 *   user may not open refuses the whole request: nothing is written.
 * - A valid request is saved scope by scope (the default scope, then websites, then store views), the fields of one
 *   configuration section at one scope together, through the platform's own configuration model, so each field's own
 *   save rules run and the section's change event is announced once per scope and section.
 * - A change can still fail on its own, and the others are saved regardless: `locked` when the scope is fixed for the
 *   setting (by the deployment configuration, or because the configuration page hides or disables its field), never
 *   attempted; `refused` when a field's own save rule refuses the value, with that rule's message, which is written
 *   for the person saving; `error` for anything else, logged on the server and reported without a message.
 * - Saving the same request again changes nothing more.
 *
 * @phpstan-type Result array{
 *     scope: string,
 *     key: string,
 *     status: 'saved'|'failed',
 *     reason?: 'locked'|'refused'|'error',
 *     message?: string
 * }
 * @api
 */
interface WizardSaverInterface
{
    /**
     * A change was saved
     */
    public const STATUS_SAVED = 'saved';

    /**
     * A change was not saved; the result's reason says why
     */
    public const STATUS_FAILED = 'failed';

    /**
     * The scope is fixed for the setting; the change was not attempted
     */
    public const REASON_LOCKED = 'locked';

    /**
     * A field's own save rule refused the value; the result carries the rule's message
     */
    public const REASON_REFUSED = 'refused';

    /**
     * The change could not be saved for a reason the server logged
     */
    public const REASON_ERROR = 'error';

    /**
     * Save a wizard's changes
     *
     * @param string $wizardId
     * @param array<mixed> $changes Each `array{scope: string, key: string, op: 'set'|'inherit', value?: mixed}`, as
     *     the browser sent it
     * @return list<Result> One result per change, in the order of the changes
     * @throws InvalidWizardRequestException When the request is refused whole; nothing is written and the reason says
     *     why
     * @throws InvalidDeclarationException When the wizard or one of the changed settings is declared wrongly
     */
    public function save(string $wizardId, array $changes): array;
}
