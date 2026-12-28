test:
	bun test

check:
	bun build --target=bun --outdir=/tmp/pp-check src/cli.ts && rm -rf /tmp/pp-check

clean:
	rm -rf node_modules /tmp/pp-check

.PHONY: test check clean
