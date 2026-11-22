<?php
/**
 * Copyright (c) 2026. Volodymyr Hryvinskyi. All rights reserved.
 * Author: Volodymyr Hryvinskyi <volodymyr@hryvinskyi.com>
 * GitHub: https://github.com/hryvinskyi
 */

declare(strict_types=1);

namespace Hryvinskyi\AdminSetupWizard\Test\Unit\Model\Http;

use Hryvinskyi\AdminSetupWizard\Api\Exception\InvalidWizardRequestException;
use Hryvinskyi\AdminSetupWizard\Model\Http\JsonBody;
use Hryvinskyi\AdminSetupWizard\Model\Http\SaveRequestReader;
use Magento\Framework\App\RequestContentInterface;
use Magento\Framework\App\RequestInterface;
use Magento\Framework\Serialize\Serializer\Json;
use PHPUnit\Framework\TestCase;

/**
 * A wizard request's body is read strictly: a JSON object, and for a save a list of changes under `changes`; anything
 * else is refused with a machine-readable reason before any use case runs
 */
class RequestReadersTest extends TestCase
{
    /**
     * A JSON object is read as its fields; an empty object has none
     *
     * @return void
     */
    public function testBodyIsTheObjectsFields(): void
    {
        $body = new JsonBody(new Json());

        self::assertSame(['changes' => [], 'n' => 1], $body->read($this->request('{"changes":[],"n":1}')));
        self::assertSame([], $body->read($this->request('{}')));
    }

    /**
     * A body that is missing, malformed, or JSON other than an object is refused with the reason `body`, and a request
     * that carries no body at all likewise
     *
     * @return void
     */
    public function testBodyThatIsNotAnObjectIsRefused(): void
    {
        $body = new JsonBody(new Json());
        $requests = [
            'empty' => $this->request(''),
            'malformed' => $this->request('{"changes":'),
            'list' => $this->request('[1,2]'),
            'text' => $this->request('"changes"'),
            'number' => $this->request('4'),
            'no body' => $this->createMock(RequestInterface::class),
        ];
        foreach ($requests as $case => $request) {
            try {
                $body->read($request);
                self::fail(sprintf('The %s body was read.', $case));
            } catch (InvalidWizardRequestException $refusal) {
                self::assertSame(InvalidWizardRequestException::REASON_BODY, $refusal->getReason(), $case);
            }
        }
    }

    /**
     * The save request is the list of changes, handed on as sent; a body without a list is refused with the reason
     * `changes`
     *
     * @return void
     */
    public function testSaveRequestIsTheListOfChanges(): void
    {
        $reader = new SaveRequestReader(new JsonBody(new Json()));
        $change = ['scope' => 'default', 'key' => 'enabled', 'op' => 'set', 'value' => true];

        self::assertSame([$change], $reader->read($this->request((string) json_encode(['changes' => [$change]]))));
        self::assertSame([], $reader->read($this->request('{"changes":[]}')));
        foreach (['{}', '{"changes":{"a":1}}', '{"changes":"all"}'] as $body) {
            try {
                $reader->read($this->request($body));
                self::fail(sprintf('%s was read as changes.', $body));
            } catch (InvalidWizardRequestException $refusal) {
                self::assertSame(InvalidWizardRequestException::REASON_CHANGES, $refusal->getReason());
            }
        }
    }

    /**
     * Build a request with a body
     *
     * @param string $content
     * @return RequestContentInterface
     */
    private function request(string $content): RequestContentInterface
    {
        $request = $this->createMock(RequestContentInterface::class);
        $request->method('getContent')->willReturn($content);

        return $request;
    }
}
