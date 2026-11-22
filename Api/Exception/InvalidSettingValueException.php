<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Exception;

/**
 * A value sent for a setting is not one the setting takes
 *
 * The reason is machine-readable (one of the REASON_* constants) and the setting's key is kept, so whatever shows the
 * refusal to a person words it in that person's language; the message is plain English, for logs and developers.
 *
 * @api
 */
class InvalidSettingValueException extends \InvalidArgumentException
{
    /**
     * The value has the wrong type, such as a number where text is expected
     */
    public const REASON_TYPE = 'type';

    /**
     * The value is not one of the choices the setting offers
     */
    public const REASON_CHOICE = 'choice';

    /**
     * The value does not match the pattern the setting is checked with
     */
    public const REASON_FORMAT = 'format';

    /**
     * The value is not a whole number within the setting's bounds
     */
    public const REASON_RANGE = 'range';

    /**
     * The value is empty where the setting needs one
     */
    public const REASON_EMPTY = 'empty';

    /**
     * The value is made only of asterisks, which reads as "keep the current secret" and would store nothing
     */
    public const REASON_OBSCURED = 'obscured';

    /**
     * @param string $reason One of the REASON_* constants
     * @param string $settingKey The key of the setting the value was sent for
     * @param string $message What is wrong, in plain English
     * @param \Throwable|null $previous
     */
    public function __construct(
        private readonly string $reason,
        private readonly string $settingKey,
        string $message,
        ?\Throwable $previous = null
    ) {
        parent::__construct($message, 0, $previous);
    }

    /**
     * Get the machine-readable reason: one of the REASON_* constants
     *
     * @return string
     */
    public function getReason(): string
    {
        return $this->reason;
    }

    /**
     * Get the key of the setting the value was sent for
     *
     * @return string
     */
    public function getSettingKey(): string
    {
        return $this->settingKey;
    }
}
