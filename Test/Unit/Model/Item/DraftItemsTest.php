<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Item;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Model\Item\DraftItems;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\AuthorizationFake;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\DraftItemFake;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * A wizard's draft items are the providers registered under its id whose access rule the user's role allows; a wrong
 * registration fails that wizard alone, naming it and the item, when its items are asked for
 */
class DraftItemsTest extends TestCase
{
    private const DENIED_RULE = 'Magento_Backend::denied_items';

    /**
     * Each wizard sees only its own items, in registration order, and only those the user may see; who may see an
     * item is asked again every time
     *
     * @return void
     */
    public function testEachWizardGetsItsOwnAllowedItems(): void
    {
        $authorization = new AuthorizationFake([self::DENIED_RULE]);
        $first = new DraftItemFake('test_item', 'Magento_Backend::admin', ['save' => 'test/item/save']);
        $second = new DraftItemFake('second_item');
        $items = new DraftItems($authorization, [
            'test_wizard' => [
                'test_item' => $first,
                'denied_item' => new DraftItemFake('denied_item', self::DENIED_RULE),
                'second_item' => $second,
            ],
            'other_wizard' => ['other_item' => new DraftItemFake('other_item')],
        ]);

        self::assertSame(['test_item' => $first, 'second_item' => $second], $items->allowedForWizard('test_wizard'));
        self::assertSame(['other_item'], array_keys($items->allowedForWizard('other_wizard')));
        self::assertSame([], $items->allowedForWizard('plain_wizard'));
        $items->allowedForWizard('test_wizard');
        self::assertCount(2, array_keys($authorization->asked, self::DENIED_RULE, true));
    }

    /**
     * A wrong registration fails its wizard with the item's name, and the other wizard still answers
     *
     * @param mixed $registration
     * @param string $named
     * @return void
     */
    #[DataProvider('wrongRegistrations')]
    public function testWrongRegistrationFailsItsWizardAlone(mixed $registration, string $named): void
    {
        $items = new DraftItems(new AuthorizationFake(), [
            'broken_wizard' => $registration,
            'other_wizard' => ['other_item' => new DraftItemFake('other_item')],
        ]);

        try {
            $items->allowedForWizard('broken_wizard');
            self::fail('A wrong registration was accepted.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_ITEM_REGISTRATION, $refusal->getReason());
            self::assertStringContainsString('"broken_wizard"', $refusal->getMessage());
            self::assertStringContainsString($named, $refusal->getMessage());
        }
        self::assertSame(['other_item'], array_keys($items->allowedForWizard('other_wizard')));
    }

    /**
     * @return array<string, array{mixed, string}>
     */
    public static function wrongRegistrations(): array
    {
        return [
            'not an array' => ['test_item', 'something other than an array'],
            'not a provider' => [['test_item' => 'a string'], '"test_item"'],
            'under another name' => [['test_item' => new DraftItemFake('other_name')], '"test_item"'],
            'an id that is not one' => [['Test-Item' => new DraftItemFake('Test-Item')], '"Test-Item"'],
            'no access rule' => [['test_item' => new DraftItemFake('test_item', 'admin')], 'access rule'],
        ];
    }
}
