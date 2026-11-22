<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Model\Item;

use Hryvinskyi\AdminSetupWizard\Api\DraftItemProviderInterface;
use Hryvinskyi\AdminSetupWizard\Api\DraftItemsInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Magento\Framework\AuthorizationInterface;

/**
 * The draft items other modules add to the `draftItems` argument in their global `etc/di.xml`
 *
 * Item name: the wizard id; item: an array whose item names are the item ids and whose items are providers. A
 * wizard's items are checked the first time they are asked for, and kept for the rest of the request: a registration
 * that is not an array, an item that is not a provider or is registered under another name than its id, or an access
 * rule that is not one fails that wizard alone, naming it and the item. Which items the signed-in user's role allows
 * is asked every time, never kept. What a provider gives at run time — its slice, its endpoints — is checked where it
 * is used, so a provider that fails there costs only its own item.
 */
class DraftItems implements DraftItemsInterface
{
    /**
     * An access rule, as `Vendor_Module::resource`
     */
    private const RESOURCE_PATTERN = '/^[A-Z][A-Za-z0-9]*_[A-Z][A-Za-z0-9]*::[A-Za-z0-9_]+$/D';

    /**
     * @var array<string, array<string, DraftItemProviderInterface>>
     */
    private array $checked = [];

    /**
     * @param AuthorizationInterface $authorization
     * @param array<mixed> $draftItems Each wizard's providers keyed by item id, keyed by wizard id
     */
    public function __construct(
        private readonly AuthorizationInterface $authorization,
        private readonly array $draftItems = []
    ) {
    }

    /**
     * @inheritDoc
     */
    public function allowedForWizard(string $wizardId): array
    {
        return array_filter(
            $this->checked[$wizardId] ??= $this->check($wizardId, $this->draftItems[$wizardId] ?? []),
            fn (DraftItemProviderInterface $item): bool => $this->authorization->isAllowed($item->getAclResource())
        );
    }

    /**
     * Check every item registered for a wizard
     *
     * @param string $wizardId
     * @param mixed $registered
     * @return array<string, DraftItemProviderInterface> Keyed by item id, in registration order
     * @throws InvalidDeclarationException
     */
    private function check(string $wizardId, mixed $registered): array
    {
        if (!is_array($registered)) {
            throw new InvalidDeclarationException(
                InvalidDeclarationException::REASON_ITEM_REGISTRATION,
                sprintf('The draft items of the wizard "%s" are declared as something other than an array.', $wizardId)
            );
        }
        $items = [];
        foreach ($registered as $name => $item) {
            $name = (string) $name;
            if (!$item instanceof DraftItemProviderInterface) {
                $this->refuse($wizardId, $name, sprintf('must implement %s', DraftItemProviderInterface::class));
            }
            $this->checkItem($wizardId, $name, $item);
            $items[$name] = $item;
        }

        return $items;
    }

    /**
     * Check one provider's id and access rule
     *
     * @param string $wizardId
     * @param string $name The name the item is registered under
     * @param DraftItemProviderInterface $item
     * @return void
     * @throws InvalidDeclarationException
     */
    private function checkItem(string $wizardId, string $name, DraftItemProviderInterface $item): void
    {
        $id = $item->getId();
        if ($id !== $name || preg_match(DraftItemProviderInterface::ID_PATTERN, $id) !== 1) {
            $this->refuse($wizardId, $name, sprintf(
                'has the id "%s"; register it under its id, a lower-case letter followed by up to 31 lower-case '
                . 'letters, digits and underscores',
                $id
            ));
        }
        if (preg_match(self::RESOURCE_PATTERN, $item->getAclResource()) !== 1) {
            $this->refuse($wizardId, $name, 'needs an access rule as Vendor_Module::resource');
        }
    }

    /**
     * Refuse an item registration, naming the wizard and the item
     *
     * @param string $wizardId
     * @param string $name
     * @param string $problem
     * @return never
     * @throws InvalidDeclarationException
     */
    private function refuse(string $wizardId, string $name, string $problem): never
    {
        throw new InvalidDeclarationException(
            InvalidDeclarationException::REASON_ITEM_REGISTRATION,
            sprintf('The draft item "%s" of the wizard "%s" %s.', $name, $wizardId, $problem)
        );
    }
}
