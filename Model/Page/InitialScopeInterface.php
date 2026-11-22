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
 * The scope a wizard's page opens at, from the `website` and `store` parameters the configuration page passes on
 *
 * @phpstan-import-type Scope from ScopeTreeInterface
 */
interface InitialScopeInterface
{
    /**
     * Resolve the scope to open at
     *
     * A store view given and among the scopes wins; else a website given and among the scopes; else the default scope.
     * A parameter that is not a positive whole number, or names a scope the wizard does not offer, is passed over
     * rather than refused, so a stale link or one from a scope beyond the wizard's reach still opens the wizard.
     *
     * @param mixed $website The `website` parameter as the request carried it
     * @param mixed $store The `store` parameter as the request carried it
     * @param list<Scope> $scopes The scopes the wizard offers
     * @return string A scope id among the scopes, or the default scope's
     */
    public function resolve(mixed $website, mixed $store, array $scopes): string;
}
