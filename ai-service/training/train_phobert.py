"""Fine-tune PhoBERT for the same document task used by the XLM-R baseline."""
from __future__ import annotations

import sys

from train_xlmr import main


if "--model" not in sys.argv:
    sys.argv.extend(["--model", "vinai/phobert-base"])


if __name__ == "__main__":
    main()
