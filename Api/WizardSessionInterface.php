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
 * What a wizard's page needs to carry on in the admin session it is answered in: the session's form key and every
 * admin address the page needs, built for that session
 *
 * When the session the page was opened in ends and the person signs in again in another tab, the page's form key and
 * secret-keyed addresses stop working; asking for these again lets the page continue without being reloaded, so no
 * unsaved edit is lost.
 *
 * @phpstan-import-type RequestEndpoints from WizardUrlsInterface
 * @phpstan-import-type Links from WizardUrlsInterface
 * @phpstan-type Session array{formKey: string, endpoints: RequestEndpoints, links: Links}
 * @api
 */
interface WizardSessionInterface
{
    /**
     * Describe the current session's form key and a wizard's addresses
     *
     * The endpoints are this module's `save` and `session` and the endpoints of each draft item the user may see; the
     * links are keyed by every scope of the wizard's scope tree.
     *
     * @param string $wizardId
     * @return Session
     * @throws UnknownWizardException When no wizard is declared under the id
     * @throws InvalidDeclarationException When the wizard or one of its draft items is declared wrongly
     * @throws LocalizedException When no form key can be made
     */
    public function describe(string $wizardId): array;
}
