test:
	python3 -m py_compile penguin_providers/*.py penguin_providers/places/*.py tests/*.py
	python3 tests/test_providers.py

clean:
	rm -rf __pycache__ penguin_providers/__pycache__ penguin_providers/places/__pycache__ tests/__pycache__ build dist *.egg-info

.PHONY: test clean
