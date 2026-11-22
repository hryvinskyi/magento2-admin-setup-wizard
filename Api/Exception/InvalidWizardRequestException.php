<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Exception;

/**
 * A wizard request the server refuses because of what the request asks: a body it cannot read, a wizard, a setting, a
 * scope or a value the wizard does not take, a setting the signed-in user may not change
 *
 * The reason is machine-readable: one of the REASON_* constants, or a reason of a plug-in's own endpoint made of
 * lower-case letters, digits and underscores. An endpoint answers it as `{"error": reason}` with status 400, and the
 * browser words it in the person's language. The message is plain English for logs and developers and never reaches
 * the browser.
 *
 * @api
 */
class InvalidWizardRequestException extends \InvalidArgumentException
{
    /**
     * The body is not a JSON object
     */
    public const REASON_BODY = 'body';

    /**
     * The body carries no list of changes
     */
    public const REASON_CHANGES = 'changes';

    /**
     * A change is not an object with a scope, a setting key and an operation, `set` with a value or `inherit`
     */
    public const REASON_CHANGE = 'change';

    /**
     * No wizard is declared under the id
     */
    public const REASON_UNKNOWN_WIZARD = 'unknown_wizard';

    /**
     * The wizard has no setting under the key
     */
    public const REASON_UNKNOWN_SETTING = 'unknown_setting';

    /**
     * The scope is not a scope id, or no such website or store view exists
     */
    public const REASON_UNKNOWN_SCOPE = 'unknown_scope';

    /**
     * The scope lies outside the wizard's reach or the setting's
     */
    public const REASON_OUT_OF_REACH = 'out_of_reach';

    /**
     * An `inherit` at the default scope, which has nothing to inherit from
     */
    public const REASON_INHERIT_AT_DEFAULT = 'inherit_at_default';

    /**
     * The value is not one the setting takes
     */
    public const REASON_INVALID_VALUE = 'invalid_value';

    /**
     * One setting is changed twice at one scope
     */
    public const REASON_DUPLICATE_CHANGE = 'duplicate_change';

    /**
     * The signed-in user may not open the wizard, or the configuration section a changed setting's field sits in
     */
    public const REASON_NOT_ALLOWED = 'not_allowed';

    /**
     * @param string $reason One of the REASON_* constants, or a plug-in endpoint's own reason
     * @param string $message What is wrong, in plain English, for logs and developers
     * @param \Throwable|null $previous
     */
    public function __construct(
        private readonly string $reason,
        string $message,
        ?\Throwable $previous = null
    ) {
        parent::__construct($message, 0, $previous);
    }

    /**
     * Get the machine-readable reason
     *
     * @return string
     */
    public function getReason(): string
    {
        return $this->reason;
    }
}
