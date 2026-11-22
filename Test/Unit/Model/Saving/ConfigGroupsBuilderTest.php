<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Saving;

use Hryvinskyi\AdminSetupWizard\Model\Saving\ConfigGroupsBuilder;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/**
 * Field values are nested under their section and groups the way the configuration page posts its form: fields under
 * `fields`, nested groups under `groups`
 */
class ConfigGroupsBuilderTest extends TestCase
{
    /**
     * A field set and a field inherited in one group, a field in a nested group, and fields of a second section
     *
     * @return void
     */
    public function testFieldsAreNestedUnderTheirSectionsAndGroups(): void
    {
        $sections = (new ConfigGroupsBuilder())->build([
            ['path' => 'test_section/general/reference', 'field' => ['value' => 'REF-ONE']],
            ['path' => 'test_section/general/layout', 'field' => ['inherit' => 1]],
            ['path' => 'test_section/remote/connection/access_key', 'field' => ['value' => 'k-1']],
            ['path' => 'test_section/rows/list', 'field' => ['value' => ['__empty' => '', '_0' => ['code' => 'a']]]],
            ['path' => 'other_section/group/field', 'field' => ['value' => 'x']],
        ]);

        self::assertSame([
            'test_section' => [
                'general' => ['fields' => [
                    'reference' => ['value' => 'REF-ONE'],
                    'layout' => ['inherit' => 1],
                ]],
                'remote' => ['groups' => ['connection' => ['fields' => ['access_key' => ['value' => 'k-1']]]]],
                'rows' => ['fields' => ['list' => ['value' => ['__empty' => '', '_0' => ['code' => 'a']]]]],
            ],
            'other_section' => ['group' => ['fields' => ['field' => ['value' => 'x']]]],
        ], $sections);
    }

    /**
     * A group holds its own fields and its nested groups side by side; a field given twice keeps the later data whole
     *
     * @return void
     */
    public function testFieldsAndNestedGroupsShareAGroup(): void
    {
        $sections = (new ConfigGroupsBuilder())->build([
            ['path' => 'test_section/remote/enabled', 'field' => ['value' => ['a' => 1, 'b' => 2]]],
            ['path' => 'test_section/remote/connection/transport', 'field' => ['value' => 'https']],
            ['path' => 'test_section/remote/enabled', 'field' => ['value' => ['c' => 3]]],
        ]);

        self::assertSame([
            'test_section' => ['remote' => [
                'fields' => ['enabled' => ['value' => ['c' => 3]]],
                'groups' => ['connection' => ['fields' => ['transport' => ['value' => 'https']]]],
            ]],
        ], $sections);
    }

    /**
     * Nothing to build is no sections
     *
     * @return void
     */
    public function testNoFieldsIsNoSections(): void
    {
        self::assertSame([], (new ConfigGroupsBuilder())->build([]));
    }

    /**
     * A path without a section, a group and a field is refused, naming it
     *
     * @param string $path
     * @return void
     */
    #[DataProvider('incompletePaths')]
    public function testIncompletePathIsRefused(string $path): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage(sprintf('"%s" is not a configuration page path', $path));

        (new ConfigGroupsBuilder())->build([['path' => $path, 'field' => ['value' => '1']]]);
    }

    /**
     * @return array<string, array{string}>
     */
    public static function incompletePaths(): array
    {
        return [
            'two segments' => ['test_section/field'],
            'empty group' => ['test_section//field'],
            'trailing slash' => ['test_section/group/'],
        ];
    }
}
