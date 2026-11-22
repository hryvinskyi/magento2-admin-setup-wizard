<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Api;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Magento\Framework\Exception\LocalizedException;

/**
 * Everything a wizard's page hands its browser code, as one JSON object
 *
 * - `wizard`: the definition's id, its title translated into the signed-in user's locale, its icon and its reach.
 * - `formKey`, `endpoints` and `links`: exactly the session document (WizardSessionInterface).
 * - `locale`: the locale the signed-in user works in.
 * - `phrases`, `plugins` and `extensions`: the wizard's contributions put together (MergedContributionsInterface).
 * - `initialScope`: the scope the page opens at — the store view or website the address names when the wizard offers
 *   it, else the default scope.
 * - `state`: the wizard's state (WizardStateInterface).
 * - `wizard`: the wizard's id, title, glyph and reach, and its breadcrumbs: the trail of the admin menu that leads to
 *   it, outermost first, translated into the signed-in user's locale (empty when the wizard declares none).
 *
 * Every map that may be empty (`phrases`, `extensions`) is an empty object when it is empty, so the document encodes
 * to JSON objects throughout. It holds nothing the state and the session would not give the signed-in user.
 *
 * @phpstan-import-type RequestEndpoints from WizardUrlsInterface
 * @phpstan-import-type Links from WizardUrlsInterface
 * @phpstan-import-type State from WizardStateInterface
 * @phpstan-import-type Plugin from MergedContributionsInterface
 * @phpstan-import-type JsonData from WizardContributionInterface
 * @phpstan-type Wizard array{
 *     id: string,
 *     title: string,
 *     breadcrumbs: list<string>,
 *     icon: string,
 *     reach: 'default'|'website'|'store'
 * }
 * @phpstan-type PageConfig array{
 *     wizard: Wizard,
 *     formKey: string,
 *     endpoints: RequestEndpoints,
 *     links: Links,
 *     locale: string,
 *     phrases: array<string, string>|\stdClass,
 *     plugins: list<Plugin>,
 *     initialScope: string,
 *     state: State,
 *     extensions: array<string, JsonData>|\stdClass
 * }
 * @api
 */
interface WizardPageConfigInterface
{
    /**
     * Build the page configuration of a wizard for the signed-in admin user
     *
     * @param string $wizardId
     * @param mixed $website The `website` parameter the page was opened with, as the request carried it
     * @param mixed $store The `store` parameter the page was opened with, as the request carried it
     * @return PageConfig
     * @throws UnknownWizardException When no wizard is declared under the id
     * @throws InvalidDeclarationException When the wizard, one of its settings, draft items or contributions is
     *     declared wrongly, or two contributions clash
     * @throws LocalizedException When no form key can be made
     */
    public function forWizard(string $wizardId, mixed $website, mixed $store): array;
}
