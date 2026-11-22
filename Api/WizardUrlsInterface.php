<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Data\WizardDefinitionInterface;

/**
 * The admin addresses a wizard's page calls and goes to
 *
 * Admin addresses can carry a per-session secret key, so the browser never builds one: every address it needs is
 * built here, for the current session. The session address alone carries no secret key, so the page can still reach
 * it once the session that issued the keys has ended; it hands out the new session's addresses.
 *
 * - `save` and `session` are this module's endpoints, each naming the wizard.
 * - `items` holds each draft item's endpoints, keyed by item id, then endpoint name; an empty map is an empty object.
 * - `advanced` leads, for each scope, to the wizard's configuration section at that scope; `close` to the wizard's
 *   close route at that scope. A website is passed as the `website` parameter and a store view as the `store`
 *   parameter, as the configuration page's own scope switcher passes them.
 *
 * @phpstan-import-type Scope from ScopeTreeInterface
 * @phpstan-type ItemEndpoints array<string, array<string, string>|\stdClass>|\stdClass
 * @phpstan-type RequestEndpoints array{save: string, session: string, items: ItemEndpoints}
 * @phpstan-type Links array{advanced: array<string, string>, close: array<string, string>}
 * @api
 */
interface WizardUrlsInterface
{
    /**
     * The admin route of this module's wizard actions, to which the action name is appended
     */
    public const ROUTE = 'hryvinskyi_setup_wizard/wizard/';

    /**
     * The parameter that names the wizard in an address of this module's actions
     */
    public const WIZARD_PARAM = 'id';

    /**
     * Get the addresses the page sends its requests to
     *
     * @param WizardDefinitionInterface $wizard
     * @param array<string,array<string,string>> $itemRoutes The admin route path of each endpoint of each draft item
     *     the page is given, keyed by item id, then endpoint name
     * @return RequestEndpoints
     */
    public function getRequestEndpoints(WizardDefinitionInterface $wizard, array $itemRoutes): array;

    /**
     * Get, for every scope, where the page's Advanced settings and Close lead
     *
     * @param WizardDefinitionInterface $wizard
     * @param list<Scope> $scopes
     * @return Links Each keyed by scope id, one address for each scope given
     * @throws \InvalidArgumentException When a scope's id is not a scope id
     */
    public function getLinks(WizardDefinitionInterface $wizard, array $scopes): array;
}
