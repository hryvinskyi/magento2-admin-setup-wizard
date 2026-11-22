<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Page;

use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;

/**
 * Turns each parameter into the scope id it would name and opens at the narrowest one the wizard offers
 */
class InitialScope implements InitialScopeInterface
{
    /**
     * A website or store view id as a parameter carries it: a positive whole number without leading zeros
     */
    private const ID_PATTERN = '/^[1-9][0-9]{0,9}$/D';

    /**
     * @inheritDoc
     */
    public function resolve(mixed $website, mixed $store, array $scopes): string
    {
        $offered = array_column($scopes, 'id');
        $candidates = [
            $this->scopeId(ScopeTreeInterface::STORE_PREFIX, $store),
            $this->scopeId(ScopeTreeInterface::WEBSITE_PREFIX, $website),
        ];
        foreach ($candidates as $candidate) {
            if ($candidate !== null && in_array($candidate, $offered, true)) {
                return $candidate;
            }
        }

        return ScopeTreeInterface::DEFAULT_SCOPE;
    }

    /**
     * Build the scope id a parameter names
     *
     * @param string $prefix
     * @param mixed $value
     * @return string|null Null when the value is not a positive whole number
     */
    private function scopeId(string $prefix, mixed $value): ?string
    {
        $text = is_int($value) ? (string) $value : $value;

        return is_string($text) && preg_match(self::ID_PATTERN, $text) === 1 ? $prefix . $text : null;
    }
}
