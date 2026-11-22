<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;
use Magento\Framework\AuthorizationInterface;

/**
 * Asks the admin's authorization whether the signed-in user's role allows the access rule the wizard's definition
 * names
 */
class WizardAccess implements WizardAccessInterface
{
    /**
     * @param WizardDefinitionsInterface $definitions
     * @param AuthorizationInterface $authorization
     */
    public function __construct(
        private readonly WizardDefinitionsInterface $definitions,
        private readonly AuthorizationInterface $authorization
    ) {
    }

    /**
     * @inheritDoc
     */
    public function isAllowed(string $wizardId): bool
    {
        return $this->authorization->isAllowed($this->definitions->get($wizardId)->getAclResource());
    }
}
