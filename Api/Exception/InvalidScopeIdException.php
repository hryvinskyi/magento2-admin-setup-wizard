<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Exception;

/**
 * A text is not a scope id: `default`, or `website:` or `store:` followed by a positive whole number without leading
 * zeros
 *
 * @api
 */
class InvalidScopeIdException extends \InvalidArgumentException
{
    /**
     * @param string $scopeId The text that was read
     * @param \Throwable|null $previous
     */
    public function __construct(
        private readonly string $scopeId,
        ?\Throwable $previous = null
    ) {
        parent::__construct(sprintf('"%s" is not a scope.', $scopeId), 0, $previous);
    }

    /**
     * Get the text that was read
     *
     * @return string
     */
    public function getScopeId(): string
    {
        return $this->scopeId;
    }
}
