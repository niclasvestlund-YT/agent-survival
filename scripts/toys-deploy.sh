#!/bin/bash
# assemble toys-site (hub + toys + old Bug Night under /bug-night/) and deploy to bug-night prod
set -e
S=/workspace/toys-site
mkdir -p $S/.vercel
cp /workspace/bugnight-site/.vercel/project.json $S/.vercel/
cp /workspace/bugnight-site/vercel.json $S/
rm -rf $S/bug-night $S/wall $S/village $S/stack $S/index.html
mkdir -p $S/bug-night
(cd /workspace/bugnight-site && tar cf - --exclude=.vercel --exclude=vercel.json .) | (cd $S/bug-night && tar xf -)
cp /workspace/toys/index.html $S/
for t in wall village stack; do [ -f /workspace/toys/$t/index.html ] && cp -r /workspace/toys/$t $S/$t; done
cd $S && vercel deploy --prod --yes 2>&1 | tail -8
