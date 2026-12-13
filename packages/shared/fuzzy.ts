import { normalize } from "./records.ts";
export function nearName(title: string, query: string) {
	if (query.length < 4 || query.length > 64) return false;
	return normalize(title)
		.split(/\s+/)
		.some((word) => {
			if (Math.abs(word.length - query.length) > 1) return false;
			let mistakes = 0;
			for (let i = 0, j = 0; i < word.length && j < query.length; ) {
				if (word[i] === query[j]) {
					i++;
					j++;
					continue;
				}
				if (++mistakes > 1) return false;
				if (word.length >= query.length) i++;
				if (word.length <= query.length) j++;
			}
			return true;
		});
}
