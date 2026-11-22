<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Session;

use Hryvinskyi\AdminSetupWizard\Api\DraftItemProviderInterface;
use Hryvinskyi\AdminSetupWizard\Api\DraftItemsInterface;
use Hryvinskyi\AdminSetupWizard\Api\ScopeTreeInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardDefinitionsInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardSessionInterface;
use Hryvinskyi\AdminSetupWizard\Api\WizardUrlsInterface;
use Magento\Framework\Data\Form\FormKey;
use Psr\Log\LoggerInterface;

/**
 * Reads the session's form key and builds the wizard's addresses over the scopes its reach offers and the endpoints of
 * the draft items the signed-in user may see
 *
 * An item's endpoints are taken only when every name and route of them can be used: a provider that throws, or names
 * an endpoint or a route that cannot be used, is logged with the wizard and the item and left out, and the session is
 * answered all the same.
 */
class WizardSession implements WizardSessionInterface
{
    /**
     * An admin route path of one to three segments, as `frontname/controller/action`
     */
    private const ROUTE_PATTERN = '#^[a-z0-9_]+(?:/[A-Za-z0-9_]+){0,2}$#D';

    /**
     * @param WizardDefinitionsInterface $definitions
     * @param ScopeTreeInterface $scopeTree
     * @param DraftItemsInterface $draftItems
     * @param WizardUrlsInterface $urls
     * @param FormKey $formKey
     * @param LoggerInterface $logger
     */
    public function __construct(
        private readonly WizardDefinitionsInterface $definitions,
        private readonly ScopeTreeInterface $scopeTree,
        private readonly DraftItemsInterface $draftItems,
        private readonly WizardUrlsInterface $urls,
        private readonly FormKey $formKey,
        private readonly LoggerInterface $logger
    ) {
    }

    /**
     * @inheritDoc
     */
    public function describe(string $wizardId): array
    {
        $wizard = $this->definitions->get($wizardId);
        $itemRoutes = [];
        foreach ($this->draftItems->allowedForWizard($wizardId) as $itemId => $item) {
            $routes = $this->routes($wizardId, $itemId, $item);
            if ($routes !== null) {
                $itemRoutes[$itemId] = $routes;
            }
        }

        return [
            'formKey' => $this->formKey->getFormKey(),
            'endpoints' => $this->urls->getRequestEndpoints($wizard, $itemRoutes),
            'links' => $this->urls->getLinks($wizard, $this->scopeTree->forReach($wizard->getReach())),
        ];
    }

    /**
     * Ask a provider for its endpoints, leaving out one whose endpoints cannot be used
     *
     * @param string $wizardId
     * @param string $itemId
     * @param DraftItemProviderInterface $item
     * @return array<string, string>|null Route paths keyed by endpoint name; null when the provider failed
     */
    private function routes(string $wizardId, string $itemId, DraftItemProviderInterface $item): ?array
    {
        try {
            $routes = $item->getEndpoints();
            foreach ($routes as $name => $route) {
                if (preg_match(DraftItemProviderInterface::ID_PATTERN, (string) $name) !== 1
                    || preg_match(self::ROUTE_PATTERN, $route) !== 1
                ) {
                    throw new \UnexpectedValueException(sprintf(
                        'The endpoint "%s" with the route "%s" cannot be used: a name is a lower-case letter followed '
                        . 'by up to 31 lower-case letters, digits and underscores, a route one to three segments.',
                        $name,
                        $route
                    ));
                }
            }
        } catch (\Throwable $failure) {
            $this->logger->error(
                'A wizard draft item gave no usable endpoints; the wizard opens without them.',
                ['wizard' => $wizardId, 'item' => $itemId, 'exception' => $failure]
            );

            return null;
        }

        return $routes;
    }
}
