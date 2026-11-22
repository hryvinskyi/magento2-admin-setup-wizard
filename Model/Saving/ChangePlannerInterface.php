<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Saving;

use Hryvinskyi\AdminSetupWizard\Api\ConfigGroupsBuilderInterface;
use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeIdInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidWizardRequestException;

/**
 * Checks a wizard's save request whole and works out what each change posts to the configuration page's form
 *
 * The saver writes only what a plan holds, so every refusal of the request as a whole happens here, before anything
 * is written.
 *
 * @phpstan-import-type Field from ConfigGroupsBuilderInterface
 * @phpstan-type PlannedChange array{
 *     scope: string,
 *     key: string,
 *     target: ScopeIdInterface,
 *     locked: bool,
 *     fields: list<Field>
 * }
 * @phpstan-type Plan array{changes: list<PlannedChange>, scopes: list<string>}
 */
interface ChangePlannerInterface
{
    /**
     * Check a request and plan its changes
     *
     * @param string $wizardId
     * @param array<mixed> $changes As the browser sent them
     * @return Plan `changes` in request order, each with the configuration page fields it posts and whether its scope
     *     is fixed for the setting; `scopes` the scope ids the changes are made at, in saving order: the default scope,
     *     then websites, then store views, each level in scope tree order
     * @throws InvalidWizardRequestException When the request is refused whole
     * @throws InvalidDeclarationException When the wizard or a changed setting is declared wrongly
     */
    public function plan(string $wizardId, array $changes): array;
}
