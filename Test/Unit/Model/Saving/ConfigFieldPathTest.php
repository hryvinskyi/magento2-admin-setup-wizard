<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Saving;

use Hryvinskyi\AdminSetupWizard\Api\ConfigFieldLookupInterface;
use Hryvinskyi\AdminSetupWizard\Model\Saving\ConfigFieldPath;
use Magento\Config\Model\Config\Structure\Element\Field;
use PHPUnit\Framework\TestCase;

/**
 * A config path is located at the place on the configuration page of the field stored under it, which differs from it
 * for a field that stores its value elsewhere; a path without a field is refused, naming it
 */
class ConfigFieldPathTest extends TestCase
{
    /**
     * The field's place on the page is the answer, whatever path it stores under
     *
     * @return void
     */
    public function testLocatesTheFieldsPlaceOnThePage(): void
    {
        $field = $this->createMock(Field::class);
        $field->method('getPath')->willReturn('test_section/remote/connection/access_key');

        self::assertSame(
            'test_section/remote/connection/access_key',
            $this->fieldPath($field)->locate('test_section/remote/access_key')
        );
    }

    /**
     * A path without a field is refused
     *
     * @return void
     */
    public function testPathWithoutAFieldIsRefused(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('test_section/general/nowhere');

        $this->fieldPath(null)->locate('test_section/general/nowhere');
    }

    /**
     * Locate over a lookup that finds the field given for every path
     *
     * @param Field|null $field
     * @return ConfigFieldPath
     */
    private function fieldPath(?Field $field): ConfigFieldPath
    {
        $lookup = $this->createMock(ConfigFieldLookupInterface::class);
        $lookup->method('find')->willReturn($field);

        return new ConfigFieldPath($lookup);
    }
}
