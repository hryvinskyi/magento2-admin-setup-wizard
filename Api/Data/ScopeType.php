<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api\Data;

/**
 * A level of the scope tree, and the reach of a wizard or a setting: the narrowest level it can be set at
 *
 * The levels nest: the default scope holds the websites, a website its store views. A reach reaches its own level and
 * every level above it, so a setting that can be set per website can also be set at the default scope, never at a
 * store view.
 *
 * @api
 */
enum ScopeType: string
{
    case Default = 'default';
    case Website = 'website';
    case Store = 'store';

    /**
     * Whether a scope of the given level is within this reach
     *
     * A reach of `store` reaches every scope, `website` the default scope and websites, `default` the default scope
     * only.
     *
     * @param ScopeType $scope The level of the scope
     * @return bool
     */
    public function reaches(ScopeType $scope): bool
    {
        return $scope->depth() <= $this->depth();
    }

    /**
     * Get the reach both this reach and another one allow: the shallower of the two
     *
     * @param ScopeType $reach
     * @return ScopeType
     */
    public function limitedTo(ScopeType $reach): ScopeType
    {
        return $reach->depth() < $this->depth() ? $reach : $this;
    }

    /**
     * How deep the level sits in the tree: the default scope at 0, a website at 1, a store view at 2
     *
     * @return int
     */
    private function depth(): int
    {
        return match ($this) {
            self::Default => 0,
            self::Website => 1,
            self::Store => 2,
        };
    }
}
