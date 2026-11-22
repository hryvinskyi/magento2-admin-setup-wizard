<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Config;

use Hryvinskyi\AdminSetupWizard\Api\Data\ScopeType;
use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidDeclarationException;
use Hryvinskyi\AdminSetupWizard\Model\Config\ConfigFieldLookup;
use Hryvinskyi\AdminSetupWizard\Model\Config\SettingPresentation;
use Magento\Config\Model\Config\Structure;
use Magento\Config\Model\Config\Structure\Element\Field;
use Magento\Config\Model\Config\Structure\Element\Group;
use Magento\Config\Model\Config\Structure\ElementInterface;
use PHPUnit\Framework\TestCase;

/**
 * A config path has a field only when the structure answers with a field whose label is more than white space; the
 * placeholder the structure gives for an unknown path, and an element that is not a field, count as no field. The
 * presentation refuses such a path, and reads a field's label, flattened options and reach
 */
class ConfigFieldLookupTest extends TestCase
{
    /**
     * A labelled field is found; a placeholder field, a blank label or a group is not
     *
     * @return void
     */
    public function testOnlyALabelledFieldCounts(): void
    {
        $labelled = $this->field('Enabled', 'section/general/enabled');
        $lookup = new ConfigFieldLookup($this->structure([
            'section/general/enabled' => $labelled,
            'section/general/unknown' => $this->field('', 'section/general/unknown'),
            'section/general/blank' => $this->field("  \n", 'section/general/blank'),
            'section/general' => $this->createMock(Group::class),
        ]));

        self::assertSame($labelled, $lookup->find('section/general/enabled'));
        self::assertNull($lookup->find('section/general/unknown'));
        self::assertNull($lookup->find('section/general/blank'));
        self::assertNull($lookup->find('section/general'));
    }

    /**
     * The presentation reads the field the lookup finds by the path it stores under: the trimmed label, the options
     * with groups flattened, and the narrowest scope it shows at
     *
     * @return void
     */
    public function testPresentationReadsTheField(): void
    {
        $presentation = new SettingPresentation(new ConfigFieldLookup($this->structure([
            'section/stored/layout' => $this->field(' Layout ', 'section/page/layout', [
                ['value' => 'compact', 'label' => 'Compact'],
                ['label' => 'More', 'value' => [['value' => 2, 'label' => 'Two'], ['value' => 'x', 'label' => null]]],
            ], false, true),
            'section/stored/flag' => $this->field('Flag', 'section/page/flag', [], false, false),
        ])));

        $layout = $presentation->present('section/stored/layout');
        self::assertSame('Layout', $layout['label']);
        self::assertSame(
            [
                ['value' => 'compact', 'label' => 'Compact'],
                ['value' => '2', 'label' => 'Two'],
                ['value' => 'x', 'label' => ''],
            ],
            $layout['options']
        );
        self::assertSame(ScopeType::Website, $layout['reach']);
        self::assertSame(ScopeType::Default, $presentation->present('section/stored/flag')['reach']);
    }

    /**
     * A path the lookup finds no field for is refused as a declaration fault, naming the path
     *
     * @return void
     */
    public function testPresentationRefusesAPathWithoutAField(): void
    {
        $presentation = new SettingPresentation(new ConfigFieldLookup($this->structure([
            'section/general/unknown' => $this->field('', ''),
        ])));

        try {
            $presentation->present('section/general/unknown');
            self::fail('A path without a labelled field was read.');
        } catch (InvalidDeclarationException $refusal) {
            self::assertSame(InvalidDeclarationException::REASON_FIELD, $refusal->getReason());
            self::assertStringContainsString('section/general/unknown', $refusal->getMessage());
        }
    }

    /**
     * A structure that answers each path with the element given for it
     *
     * @param array<string, ElementInterface> $elements
     * @return Structure
     */
    private function structure(array $elements): Structure
    {
        $structure = $this->createMock(Structure::class);
        $structure->method('getElementByConfigPath')->willReturnCallback(
            static fn (string $path): ElementInterface => $elements[$path]
        );

        return $structure;
    }

    /**
     * A field with a label, a page path and options, showing at the scopes given
     *
     * @param string $label
     * @param string $path
     * @param array<mixed> $options
     * @param bool $inStore
     * @param bool $inWebsite
     * @return Field
     */
    private function field(
        string $label,
        string $path,
        array $options = [],
        bool $inStore = true,
        bool $inWebsite = true
    ): Field {
        $field = $this->createMock(Field::class);
        $field->method('getLabel')->willReturn($label);
        $field->method('getPath')->willReturn($path);
        $field->method('getOptions')->willReturn($options);
        $field->method('showInStore')->willReturn($inStore);
        $field->method('showInWebsite')->willReturn($inWebsite);

        return $field;
    }
}
