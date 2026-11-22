<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Setting\Kind;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidSettingValueException;
use Hryvinskyi\AdminSetupWizard\Api\SettingKindInterface;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\ChoiceKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\FlagKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\NumberKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\SecretKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\TextKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptor;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingKinds;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\PresentationFake;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Each kind shows a stored value the way the browser expects it and turns what the browser sends into the value to
 * store, refusing a value the setting does not take with a machine-readable reason; a secret never leaves the server;
 * the pool finds a kind by its code and fails loudly otherwise
 */
class SettingKindsTest extends TestCase
{
    private const PATH = 'section/group/field';

    /**
     * Only a stored `1` is a set flag; a flag is stored as `1` or `0` and takes only booleans
     *
     * @return void
     */
    public function testFlag(): void
    {
        $flag = new FlagKind();

        self::assertTrue($flag->present('1'));
        self::assertFalse($flag->present('0'));
        self::assertFalse($flag->present(null));
        self::assertFalse($flag->present('yes'));
        self::assertSame('1', $flag->toStored($this->setting('flag'), true));
        self::assertSame('0', $flag->toStored($this->setting('flag'), false));

        $this->assertRefused(
            InvalidSettingValueException::REASON_TYPE,
            fn () => $flag->toStored($this->setting('flag'), '1')
        );
    }

    /**
     * The text, choice and number kinds show the stored text, empty for nothing
     *
     * @return void
     */
    public function testTextualKindsShowTheStoredText(): void
    {
        $kinds = [new TextKind(), new ChoiceKind(new PresentationFake()), new NumberKind()];
        self::assertSame(['text', 'choice', 'number'], array_map(
            static fn (SettingKindInterface $kind): string => $kind->getCode(),
            $kinds
        ));
        foreach ($kinds as $kind) {
            self::assertSame('REF-ABC', $kind->present('REF-ABC'));
            self::assertSame('', $kind->present(null));
        }
    }

    /**
     * Text is stored trimmed, in capitals when the setting is case-insensitive; with a pattern, only matching text
     * (after trimming and capitals) or empty text is taken
     *
     * @return void
     */
    public function testTextIsStoredTrimmedAndMatchesItsPattern(): void
    {
        $text = new TextKind();

        self::assertSame('ref-abc', $text->toStored($this->setting('text'), '  ref-abc '));
        self::assertSame('REF-ABC123', $text->toStored($this->setting('text', true), ' ref-abc123 '));
        self::assertSame('REF-ABC123', $text->toStored($this->patterned('/^REF-[A-Z0-9]+$/D', true), ' ref-abc123 '));
        self::assertSame('', $text->toStored($this->patterned('/^REF-[A-Z0-9]+$/D', true), '  '));
        self::assertSame('cdn.example.com', $text->toStored($this->patterned('/^[a-z.]+$/iD'), 'cdn.example.com'));

        try {
            $text->toStored($this->patterned('/^REF-[A-Z0-9]+$/D'), 'REF-abc');
            self::fail('Text that does not match the pattern is refused.');
        } catch (InvalidSettingValueException $refusal) {
            self::assertSame(InvalidSettingValueException::REASON_FORMAT, $refusal->getReason());
            self::assertSame('key', $refusal->getSettingKey());
            self::assertSame('"REF-abc" is not in the format the setting "key" takes.', $refusal->getMessage());
        }
    }

    /**
     * Every textual kind refuses anything but text, as a value of the wrong type
     *
     * @return void
     */
    public function testTextualKindsRefuseNonText(): void
    {
        foreach ([new TextKind(), new ChoiceKind(new PresentationFake()), new NumberKind()] as $kind) {
            try {
                $kind->toStored($this->setting($kind->getCode()), 12);
                self::fail(sprintf('The %s kind refuses a number sent as a number.', $kind->getCode()));
            } catch (InvalidSettingValueException $refusal) {
                self::assertSame(InvalidSettingValueException::REASON_TYPE, $refusal->getReason());
                self::assertStringContainsString('"key"', $refusal->getMessage());
            }
        }
    }

    /**
     * A choice is taken only when it is one of the options the field offers for the setting's path
     *
     * @return void
     */
    public function testChoiceMustBeAnOption(): void
    {
        $choice = new ChoiceKind(new PresentationFake([
            self::PATH => PresentationFake::field('Layout', options: ['compact', 'wide', '']),
        ]));

        self::assertSame('wide', $choice->toStored($this->setting('choice'), ' wide '));
        self::assertSame('', $choice->toStored($this->setting('choice'), ''));

        try {
            $choice->toStored($this->setting('choice'), 'narrow');
            self::fail('A value that is not an option is refused.');
        } catch (InvalidSettingValueException $refusal) {
            self::assertSame(InvalidSettingValueException::REASON_CHOICE, $refusal->getReason());
            self::assertSame('"narrow" is not one of the choices of the setting "key".', $refusal->getMessage());
        }
    }

    /**
     * A number is taken only as a whole number within the setting's bounds, and stored as that number
     *
     * @return void
     */
    public function testNumberMustBeAWholeNumberWithinItsBounds(): void
    {
        $number = new NumberKind();

        self::assertSame('30', $number->toStored($this->bounded(30, 1000), ' 30 '));
        self::assertSame('1000', $number->toStored($this->bounded(30, 1000), '1000'));
        self::assertSame('7', $number->toStored($this->bounded(null, null), '+7'));
        self::assertSame('-4', $number->toStored($this->bounded(null, 10), '-4'));
        foreach ([
            ['29', 30, 1000, 'The setting "key" takes a whole number from 30 to 1000.'],
            ['1001', 30, 1000, 'The setting "key" takes a whole number from 30 to 1000.'],
            ['2.5', 1, null, 'The setting "key" takes a whole number of at least 1.'],
            ['11', null, 10, 'The setting "key" takes a whole number of at most 10.'],
            ['', null, null, 'The setting "key" takes a whole number.'],
            ['07', null, null, 'The setting "key" takes a whole number.'],
        ] as [$wire, $min, $max, $message]) {
            try {
                $number->toStored($this->bounded($min, $max), $wire);
                self::fail(sprintf('"%s" is refused.', $wire));
            } catch (InvalidSettingValueException $refusal) {
                self::assertSame(InvalidSettingValueException::REASON_RANGE, $refusal->getReason());
                self::assertSame($message, $refusal->getMessage());
            }
        }
    }

    /**
     * A secret is presented as whether it is set and nothing else, whatever is stored
     *
     * @param string|null $stored
     * @param bool $set
     * @return void
     */
    #[DataProvider('storedSecrets')]
    public function testSecretShowsOnlyWhetherItIsSet(?string $stored, bool $set): void
    {
        self::assertSame(['set' => $set], (new SecretKind())->present($stored));
    }

    /**
     * Stored values of a secret, with whether each counts as set
     *
     * @return array<string, array{string|null, bool}>
     */
    public static function storedSecrets(): array
    {
        return [
            'an encrypted value' => ['0:3:encrypted-value', true],
            'a plain value' => ['s3cr3t', true],
            'asterisks' => ['******', true],
            'a value that looks like a flag' => ['1', true],
            'empty' => ['', false],
            'nothing stored' => [null, false],
        ];
    }

    /**
     * A new secret is stored as sent, trimmed
     *
     * @return void
     */
    public function testSecretIsStoredTrimmed(): void
    {
        self::assertSame('s3cr3t', (new SecretKind())->toStored($this->setting('secret'), ' s3cr3t '));
    }

    /**
     * A secret that is empty, not text, or made only of asterisks is refused
     *
     * @param mixed $wire
     * @param string $reason
     * @return void
     */
    #[DataProvider('unusableSecrets')]
    public function testUnusableSecretIsRefused(mixed $wire, string $reason): void
    {
        $this->assertRefused(
            $reason,
            fn () => (new SecretKind())->toStored($this->setting('secret'), $wire)
        );
    }

    /**
     * Secrets the secret kind refuses, with the reason
     *
     * @return array<string, array{mixed, string}>
     */
    public static function unusableSecrets(): array
    {
        return [
            'empty' => ['', InvalidSettingValueException::REASON_EMPTY],
            'blank' => ['   ', InvalidSettingValueException::REASON_EMPTY],
            'not text' => [true, InvalidSettingValueException::REASON_EMPTY],
            'null' => [null, InvalidSettingValueException::REASON_EMPTY],
            'asterisks' => ['******', InvalidSettingValueException::REASON_OBSCURED],
            'one asterisk' => ['*', InvalidSettingValueException::REASON_OBSCURED],
        ];
    }

    /**
     * The pool resolves a kind by its code
     *
     * @return void
     */
    public function testPoolResolvesByCode(): void
    {
        $flag = new FlagKind();
        $kinds = new SettingKinds(['flag' => $flag, 'text' => new TextKind()]);

        self::assertSame($flag, $kinds->get('flag'));
        self::assertSame('text', $kinds->get('text')->getCode());
    }

    /**
     * An unknown code, an item that is not a kind, or a kind under another code is refused when that code is asked
     * for, and the other codes still answer
     *
     * @return void
     */
    public function testPoolRefusesUnusableItemsOnlyWhenAskedFor(): void
    {
        $kinds = new SettingKinds([
            'flag' => new FlagKind(),
            'toggle' => new FlagKind(),
            'colour' => new \stdClass(),
        ]);

        foreach ([
            'shade' => InvalidDeclarationException::REASON_KIND,
            'toggle' => InvalidDeclarationException::REASON_KIND_REGISTRATION,
            'colour' => InvalidDeclarationException::REASON_KIND_REGISTRATION,
        ] as $code => $reason) {
            try {
                $kinds->get($code);
                self::fail(sprintf('The code "%s" was answered.', $code));
            } catch (InvalidDeclarationException $refusal) {
                self::assertSame($reason, $refusal->getReason());
                self::assertStringContainsString(sprintf('"%s"', $code), $refusal->getMessage());
            }
        }
        self::assertSame('flag', $kinds->get('flag')->getCode());
    }

    /**
     * Assert that a call refuses the value with a reason, naming the setting
     *
     * @param string $reason
     * @param callable(): mixed $call
     * @return void
     */
    private function assertRefused(string $reason, callable $call): void
    {
        try {
            $call();
            self::fail('The value was taken.');
        } catch (InvalidSettingValueException $refusal) {
            self::assertSame($reason, $refusal->getReason());
            self::assertSame('key', $refusal->getSettingKey());
            self::assertStringContainsString('"key"', $refusal->getMessage());
        }
    }

    /**
     * Describe a setting of a kind
     *
     * @param string $kind
     * @param bool $caseInsensitive
     * @return SettingDescriptor
     */
    private function setting(string $kind, bool $caseInsensitive = false): SettingDescriptor
    {
        return new SettingDescriptor('key', self::PATH, $kind, 'basics', null, $caseInsensitive);
    }

    /**
     * Describe a text setting with a format pattern
     *
     * @param string $pattern
     * @param bool $caseInsensitive
     * @return SettingDescriptor
     */
    private function patterned(string $pattern, bool $caseInsensitive = false): SettingDescriptor
    {
        return new SettingDescriptor('key', self::PATH, 'text', 'basics', $pattern, $caseInsensitive);
    }

    /**
     * Describe a number setting with bounds
     *
     * @param int|null $min
     * @param int|null $max
     * @return SettingDescriptor
     */
    private function bounded(?int $min, ?int $max): SettingDescriptor
    {
        return new SettingDescriptor('key', self::PATH, 'number', 'basics', null, false, $min, $max);
    }
}
