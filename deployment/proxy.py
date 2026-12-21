"""Optional per-user local port relay. No privileged process or LAN listener."""

import asyncio


async def copy(reader, writer):
    while data := await asyncio.wait_for(reader.read(65536), timeout=320):
        writer.write(data)
        await writer.drain()
    if writer.can_write_eof():
        writer.write_eof()


async def relay(reader, writer):
    upstream = None
    try:
        response, upstream = await asyncio.open_connection("127.0.0.1", 8000)
        async with asyncio.TaskGroup() as group:
            group.create_task(copy(reader, upstream))
            group.create_task(copy(response, writer))
    except* OSError:
        pass
    finally:
        writer.close()
        if upstream:
            upstream.close()


async def main():
    async with await asyncio.start_server(relay, "127.0.0.1", 80) as server:
        await server.serve_forever()


if __name__ == "__main__":
    asyncio.run(main())
