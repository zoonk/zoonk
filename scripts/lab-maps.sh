echo LABMAPS $(find apps/$1/.next/output/static -name "*.map" | wc -l) published, $(grep -rl sourceMappingURL= apps/$1/.next/output/static/_next --include=*.js | wc -l) comments
node scripts/lab-pages.mjs report
