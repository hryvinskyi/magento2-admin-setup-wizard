<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownWizardException;
use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardUrlsInterface;
use Magento\Backend\App\Action;
use Magento\Backend\App\Action\Context;
use Magento\Framework\Exception\NotFoundException;

/**
 * An action of a wizard the request names by its id; it has no access rule of its own
 *
 * The admin asks whether the action is allowed once the signed-in user is known and before the action runs. The
 * answer is the rule the named wizard's definition gives, asked per request: a user whose role lacks it gets the
 * admin's "denied" answer and nothing is read. An id no wizard is declared under is answered as the admin answers an
 * address it does not know, so the action never runs for it either.
 */
abstract class AbstractWizardAction extends Action
{
    /**
     * @param Context $context
     * @param WizardAccessInterface $wizardAccess
     */
    public function __construct(
        Context $context,
        private readonly WizardAccessInterface $wizardAccess
    ) {
        parent::__construct($context);
    }

    /**
     * Whether the signed-in user may open the wizard the request names
     *
     * @return bool
     * @throws NotFoundException When no wizard is declared under the id
     */
    protected function _isAllowed(): bool
    {
        try {
            return $this->wizardAccess->isAllowed($this->wizardId());
        } catch (UnknownWizardException $unknown) {
            throw new NotFoundException(__('No wizard is declared under this id.'), $unknown);
        }
    }

    /**
     * Read the id of the wizard the request names
     *
     * @return string Empty when the request names none
     */
    protected function wizardId(): string
    {
        $wizardId = $this->getRequest()->getParam(WizardUrlsInterface::WIZARD_PARAM);

        return is_string($wizardId) ? $wizardId : '';
    }
}
