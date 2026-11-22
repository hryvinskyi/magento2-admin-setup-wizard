<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\Http\JsonAnswerInterface;
use Hryvinskyi\AdminSetupWizard\Api\Http\SaveRequestReaderInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSaverInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardStateInterface;
use Magento\Backend\App\Action\Context;
use Magento\Framework\App\Action\HttpPostActionInterface;
use Magento\Framework\Controller\Result\Json;

/**
 * Saves a wizard's setting changes and answers with the result of each and the wizard's state after the save
 *
 * The body is JSON (`{"changes": [...]}`); the admin's form key travels in the query string, where the admin checks
 * it before this runs. A request refused whole writes nothing and answers 400 `{"error": reason}`; a failure of the
 * server answers 500 `{"error": "error"}` and is logged.
 */
class Save extends AbstractWizardAction implements HttpPostActionInterface
{
    /**
     * @param Context $context
     * @param WizardAccessInterface $wizardAccess
     * @param SaveRequestReaderInterface $requestReader
     * @param WizardSaverInterface $saver
     * @param WizardStateInterface $state
     * @param JsonAnswerInterface $jsonAnswer
     */
    public function __construct(
        Context $context,
        WizardAccessInterface $wizardAccess,
        private readonly SaveRequestReaderInterface $requestReader,
        private readonly WizardSaverInterface $saver,
        private readonly WizardStateInterface $state,
        private readonly JsonAnswerInterface $jsonAnswer
    ) {
        parent::__construct($context, $wizardAccess);
    }

    /**
     * Save the changes and answer `{"results": [...], "state": {...}}`
     *
     * @return Json
     */
    public function execute(): Json
    {
        $wizardId = $this->wizardId();

        return $this->jsonAnswer->answer('save', fn (): array => [
            'results' => $this->saver->save($wizardId, $this->requestReader->read($this->getRequest())),
            'state' => $this->state->forWizard($wizardId),
        ]);
    }
}
