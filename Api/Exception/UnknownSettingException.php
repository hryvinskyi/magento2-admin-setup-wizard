<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Exception;

/**
 * A wizard has no setting declared under the key asked for
 *
 * @api
 */
class UnknownSettingException extends \InvalidArgumentException
{
    /**
     * @param string $wizardId
     * @param string $settingKey
     * @param \Throwable|null $previous
     */
    public function __construct(
        private readonly string $wizardId,
        private readonly string $settingKey,
        ?\Throwable $previous = null
    ) {
        parent::__construct(
            sprintf('The wizard "%s" has no setting declared under "%s".', $wizardId, $settingKey),
            0,
            $previous
        );
    }

    /**
     * Get the wizard that was asked
     *
     * @return string
     */
    public function getWizardId(): string
    {
        return $this->wizardId;
    }

    /**
     * Get the key that was asked for
     *
     * @return string
     */
    public function getSettingKey(): string
    {
        return $this->settingKey;
    }
}
