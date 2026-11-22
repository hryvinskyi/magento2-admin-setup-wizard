<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Exception;

/**
 * No wizard is declared under the id asked for
 *
 * @api
 */
class UnknownWizardException extends \InvalidArgumentException
{
    /**
     * @param string $wizardId
     * @param \Throwable|null $previous
     */
    public function __construct(
        private readonly string $wizardId,
        ?\Throwable $previous = null
    ) {
        parent::__construct(sprintf('No wizard is declared under the id "%s".', $wizardId), 0, $previous);
    }

    /**
     * Get the id that was asked for
     *
     * @return string
     */
    public function getWizardId(): string
    {
        return $this->wizardId;
    }
}
