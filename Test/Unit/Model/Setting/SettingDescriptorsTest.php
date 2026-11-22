<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Setting;

use Hryvinskyi\AdminSetupWizard\Api\Data\SettingDescriptorInterface;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Api\Exception\UnknownSettingException;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\FlagKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\Kind\TextKind;
use Hryvinskyi\AdminSetupWizard\Model\Setting\PatternTranslator;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingDescriptors;
use Hryvinskyi\AdminSetupWizard\Model\Setting\SettingKinds;
use Hryvinskyi\AdminSetupWizard\Test\Unit\Fake\SettingDescriptorFactoryFake;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Settings are declared per wizard and read in declaration order; each wizard sees only its own, and a declaration
 * the wizard could not use fails that wizard alone, naming the wizard and the setting
 */
class SettingDescriptorsTest extends TestCase
{
    private const VALID = ['path' => 'section/group/field', 'kind' => 'text', 'step' => 'basics'];

    /**
     * Every key of a declaration reaches its description, the step included
     *
     * @return void
     */
    public function testDeclarationsBecomeDescriptions(): void
    {
        $descriptors = $this->descriptors(['test_wizard' => [
            'enabled' => ['path' => 'section/general/enabled', 'kind' => 'flag', 'step' => 'basics'],
            'reference' => [
                'path' => 'section/general/reference',
                'kind' => 'text',
                'step' => 'basics',
                'pattern' => '/^REF-[A-Z0-9]+$/D',
                'case_insensitive' => true,
            ],
            'retries' => [
                'path' => 'section/queue/retries',
                'kind' => 'text',
                'step' => 'extra-step',
                'min' => '1',
                'max' => 10,
            ],
        ]])->forWizard('test_wizard');

        self::assertSame(['enabled', 'reference', 'retries'], $this->keys($descriptors));
        self::assertSame('section/general/enabled', $descriptors[0]->getPath());
        self::assertSame('flag', $descriptors[0]->getKind());
        self::assertSame('basics', $descriptors[0]->getStep());
        self::assertNull($descriptors[0]->getPattern());
        self::assertFalse($descriptors[0]->isCaseInsensitive());
        self::assertNull($descriptors[0]->getMin());
        self::assertSame('/^REF-[A-Z0-9]+$/D', $descriptors[1]->getPattern());
        self::assertTrue($descriptors[1]->isCaseInsensitive());
        self::assertSame('extra-step', $descriptors[2]->getStep());
        self::assertSame(1, $descriptors[2]->getMin());
        self::assertSame(10, $descriptors[2]->getMax());
    }

    /**
     * Two wizards each see only their own settings, and may store one under the same path
     *
     * @return void
     */
    public function testEachWizardSeesOnlyItsOwnSettings(): void
    {
        $descriptors = $this->descriptors([
            'test_wizard' => ['first' => self::VALID, 'second' => ['path' => 'section/group/second'] + self::VALID],
            'other_wizard' => ['shared' => self::VALID],
        ]);

        self::assertSame(['first', 'second'], $this->keys($descriptors->forWizard('test_wizard')));
        self::assertSame(['shared'], $this->keys($descriptors->forWizard('other_wizard')));
        self::assertSame([], $descriptors->forWizard('quiet_wizard'));
        self::assertSame('section/group/field', $descriptors->get('other_wizard', 'shared')->getPath());
    }

    /**
     * A setting is found by its wizard and key; a key the wizard has no setting under is refused, naming both, even
     * when another wizard has it
     *
     * @return void
     */
    public function testSettingIsFoundByItsWizardAndKey(): void
    {
        $descriptors = $this->descriptors([
            'test_wizard' => ['first' => self::VALID],
            'other_wizard' => ['shared' => self::VALID],
        ]);

        self::assertSame('first', $descriptors->get('test_wizard', 'first')->getKey());
        try {
            $descriptors->get('test_wizard', 'shared');
            self::fail('Another wizard\'s setting was answered.');
        } catch (UnknownSettingException $refusal) {
            self::assertSame('test_wizard', $refusal->getWizardId());
            self::assertSame('shared', $refusal->getSettingKey());
        }
    }

    /**
     * A declaration the wizard could not use fails when that wizard is asked for, naming the wizard and the setting,
     * and the other wizard still answers
     *
     * @param mixed $declarations The broken wizard's settings
     * @param string $reason
     * @param string $message
     * @return void
     */
    #[DataProvider('unusableDeclarations')]
    public function testUnusableDeclarationFailsOnlyItsWizard(
        mixed $declarations,
        string $reason,
        string $message
    ): void {
        $descriptors = $this->descriptors([
            'other_wizard' => $declarations,
            'test_wizard' => ['first' => self::VALID],
        ]);

        foreach ([
            static fn () => $descriptors->forWizard('other_wizard'),
            static fn () => $descriptors->get('other_wizard', 'anything'),
        ] as $ask) {
            try {
                $ask();
                self::fail('An unusable declaration was answered.');
            } catch (InvalidDeclarationException $refusal) {
                self::assertSame($reason, $refusal->getReason());
                self::assertStringContainsString('"other_wizard"', $refusal->getMessage());
                self::assertStringContainsString($message, $refusal->getMessage());
            }
        }
        self::assertSame(['first'], $this->keys($descriptors->forWizard('test_wizard')));
    }

    /**
     * Declarations that fail, with the reason and part of the message each one fails with
     *
     * @return array<string, array{mixed, string, string}>
     */
    public static function unusableDeclarations(): array
    {
        $declaration = InvalidDeclarationException::REASON_DECLARATION;

        return [
            'two settings under one path' => [
                ['first' => self::VALID, 'second' => self::VALID],
                InvalidDeclarationException::REASON_DUPLICATE_PATH,
                '"first" and "second"',
            ],
            'an unknown kind' => [
                ['field' => ['kind' => 'colour'] + self::VALID],
                InvalidDeclarationException::REASON_KIND,
                'No setting kind is registered under "colour"',
            ],
            'a two-segment path' => [
                ['field' => ['path' => 'group/field'] + self::VALID],
                InvalidDeclarationException::REASON_PATH,
                'at least three segments',
            ],
            'a path with an empty segment' => [
                ['field' => ['path' => 'section//field'] + self::VALID],
                InvalidDeclarationException::REASON_PATH,
                'at least three segments',
            ],
            'an unknown declaration key' => [
                ['field' => self::VALID + ['caseInsensitive' => true]],
                $declaration,
                'unknown keys: caseInsensitive',
            ],
            'a key with capitals' => [
                ['Field' => self::VALID],
                InvalidDeclarationException::REASON_SETTING_KEY,
                '"Field"',
            ],
            'a missing kind' => [
                ['field' => ['path' => 'a/b/c', 'step' => 'basics']],
                $declaration,
                'needs "kind" as text',
            ],
            'a step with spaces' => [
                ['field' => ['step' => 'my step'] + self::VALID],
                InvalidDeclarationException::REASON_STEP,
                'step id',
            ],
            'a setting not an array' => [['field' => 'section/group/field'], $declaration, 'other than an array'],
            'the settings not an array' => ['section/group/field', $declaration, 'other than an array'],
            'a bound not a number' => [['field' => ['min' => 'one'] + self::VALID], $declaration, '"min"'],
            'crossed bounds' => [
                ['field' => ['min' => 5, 'max' => 2] + self::VALID],
                InvalidDeclarationException::REASON_BOUNDS,
                'lower bound above',
            ],
            'a case flag not a boolean' => [
                ['field' => ['case_insensitive' => 'yes'] + self::VALID],
                $declaration,
                '"case_insensitive"',
            ],
            'a pattern the browser reads differently' => [
                ['field' => ['pattern' => '/^(?<code>x)$/'] + self::VALID],
                InvalidDeclarationException::REASON_PATTERN,
                'pattern the browser cannot use',
            ],
            'an empty pattern' => [
                ['field' => ['pattern' => ''] + self::VALID],
                InvalidDeclarationException::REASON_PATTERN,
                'empty pattern',
            ],
        ];
    }

    /**
     * Build the registry over declarations, with the flag and text kinds known
     *
     * @param array<mixed> $declarations
     * @return SettingDescriptors
     */
    private function descriptors(array $declarations): SettingDescriptors
    {
        return new SettingDescriptors(
            new SettingDescriptorFactoryFake(),
            new SettingKinds(['flag' => new FlagKind(), 'text' => new TextKind()]),
            new PatternTranslator(),
            $declarations
        );
    }

    /**
     * Read the keys of descriptions, in order
     *
     * @param list<SettingDescriptorInterface> $descriptors
     * @return list<string>
     */
    private function keys(array $descriptors): array
    {
        return array_map(
            static fn (SettingDescriptorInterface $descriptor): string => $descriptor->getKey(),
            $descriptors
        );
    }
}
