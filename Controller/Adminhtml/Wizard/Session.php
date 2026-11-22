<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Http\JsonAnswerInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSessionInterface;
use Magento\Backend\App\Action\Context;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\Controller\Result\Json;

/**
 * Answers a wizard's page with the current admin session's form key and the wizard's addresses:
 * `{"formKey": text, "endpoints": {...}, "links": {"advanced": {...}, "close": {...}}}`
 *
 * It is reached without the URL secret key, since the page asks for it exactly when its keys have stopped working,
 * but it still needs a signed-in admin user the wizard's access rule allows. Asked by a page whose session has ended,
 * the admin answers it with its own "session expired" answer.
 */
class Session extends AbstractWizardAction implements HttpGetActionInterface
{
    /**
     * Actions reached without the URL secret key
     *
     * @var string[]
     */
    protected $_publicActions = ['session'];

    /**
     * @param Context $context
     * @param WizardAccessInterface $wizardAccess
     * @param WizardSessionInterface $session
     * @param JsonAnswerInterface $jsonAnswer
     */
    public function __construct(
        Context $context,
        WizardAccessInterface $wizardAccess,
        private readonly WizardSessionInterface $session,
        private readonly JsonAnswerInterface $jsonAnswer
    ) {
        parent::__construct($context, $wizardAccess);
    }

    /**
     * Answer with the session's form key and the wizard's addresses
     *
     * @return Json
     */
    public function execute(): Json
    {
        $wizardId = $this->wizardId();

        return $this->jsonAnswer->answer('session', fn (): array => $this->session->describe($wizardId));
    }
}
