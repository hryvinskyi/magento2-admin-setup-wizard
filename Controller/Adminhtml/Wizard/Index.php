<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Controller\Adminhtml\Wizard;

use Hryvinskyi\AdminSetupWizard\Api\WizardAccessInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;
use Hryvinskyi\AdminSetupWizard\Model\Page\WizardIslandFactoryInterface;
use Hryvinskyi\AdminUi\Api\Page\IslandPageInterface;
use Magento\Backend\App\Action\Context;
use Magento\Backend\Model\View\Result\Page;
use Magento\Framework\App\Action\HttpGetActionInterface;
use Magento\Framework\View\Result\PageFactory;

/**
 * Shows the page of the wizard the request names: the one page every wizard is served from
 *
 * By the time this runs the admin has answered an unknown wizard id with its "not found" and a user without the
 * wizard's access rule with its "denied". The page is opened for the wizard and the scope the request names (the
 * `website` and `store` parameters the configuration page passes on) before it is rendered: the admin page host is
 * opened with the wizard's island, so a wizard declared wrongly fails the request with the admin's error page instead
 * of rendering an empty page. The page's title, breadcrumbs and active menu item are the definition's, the title and
 * breadcrumbs translated.
 */
class Index extends AbstractWizardAction implements HttpGetActionInterface
{
    /**
     * @param Context $context
     * @param WizardAccessInterface $wizardAccess
     * @param WizardDefinitionsInterface $definitions
     * @param IslandPageInterface $islandPage The page host the page's layout prints the island from
     * @param WizardIslandFactoryInterface $islands
     * @param PageFactory $pageFactory
     */
    public function __construct(
        Context $context,
        WizardAccessInterface $wizardAccess,
        private readonly WizardDefinitionsInterface $definitions,
        private readonly IslandPageInterface $islandPage,
        private readonly WizardIslandFactoryInterface $islands,
        private readonly PageFactory $pageFactory
    ) {
        parent::__construct($context, $wizardAccess);
    }

    /**
     * Open the wizard's page and render it under the definition's title, breadcrumbs and menu item
     *
     * @return Page
     * @throws \Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException When the wizard is declared
     *     wrongly or its contributions clash
     * @throws \Hryvinskyi\AdminUi\Api\Exception\InvalidIslandException When the island cannot be printed
     * @throws \Magento\Framework\Exception\LocalizedException When no form key can be made or a file cannot be
     *     resolved
     */
    public function execute(): Page
    {
        $wizardId = $this->wizardId();
        $wizard = $this->definitions->get($wizardId);
        $request = $this->getRequest();
        $this->islandPage->open(
            $this->islands->create($wizardId, $request->getParam('website'), $request->getParam('store'))
        );

        $page = $this->pageFactory->create();
        if (!$page instanceof Page) {
            throw new \LogicException('The admin area renders admin pages.');
        }
        $page->setActiveMenu($wizard->getMenuId());
        foreach ($wizard->getBreadcrumbs() as $breadcrumb) {
            $label = (string) __($breadcrumb);
            $page->addBreadcrumb($label, $label);
        }
        $page->getConfig()->getTitle()->prepend((string) __($wizard->getTitle()));

        return $page;
    }
}
