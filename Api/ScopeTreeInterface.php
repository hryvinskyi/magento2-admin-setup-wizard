<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;

/**
 * The scopes a setting can be set at, as a wizard names them
 *
 * A scope id is `default`, `website:<website id>` or `store:<store view id>`. The default scope comes first, then each
 * website followed by its store views, websites and store views in their sort order, then by name; the admin store is
 * not a scope.
 *
 * A scope is sent to the browser as a plain array: `id`, `type` (the ScopeType's value), `name`, `code` (empty for
 * the default scope), `domain` (a website's, when it has one) and `parent` (null for the default scope, the default
 * scope for a website, the website for a store view).
 *
 * @phpstan-type Scope array{
 *     id: string,
 *     type: 'default'|'website'|'store',
 *     name: string,
 *     code: string,
 *     domain?: string,
 *     parent: string|null
 * }
 * @api
 */
interface ScopeTreeInterface
{
    /**
     * The id of the default scope
     */
    public const DEFAULT_SCOPE = 'default';

    /**
     * What a website's scope id starts with; the website id follows
     */
    public const WEBSITE_PREFIX = 'website:';

    /**
     * What a store view's scope id starts with; the store view id follows
     */
    public const STORE_PREFIX = 'store:';

    /**
     * Get the scopes a reach offers, in tree order
     *
     * A website names the host of its default store view's base URL as its domain, when it has one.
     *
     * @param ScopeType $reach `default` gives the default scope alone, `website` adds the websites, `store` adds the
     *     store views
     * @return list<Scope>
     */
    public function forReach(ScopeType $reach): array;
}
