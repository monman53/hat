// The button to share a picture, and its dialog. It works like in geometric-sculpture-designer.
const ShareButton = {
    props: {
        makeImage: Function, // Returns a promise of a PNG blob
        name: String, // Of the file, without .png
        text: String, // For posts
    },
    template: `
        <button class="share" title="Share a picture" aria-label="Share" @click="open">
            <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.3"
                stroke-linecap="round" stroke-linejoin="round">
                <path d="M8 10V1.5M5 4.2 8 1.5l3 2.7M4.5 7H3v7.5h10V7h-1.5" />
            </svg>
        </button>
        <dialog ref="dialog" aria-label="Share" @close="closed" @click.self="$refs.dialog.close()">
            <div class="sheet">
                <img v-if="src" :src="src" alt="The picture to share">
                <nav>
                    <button v-if="canShare" @click="share">Share…</button>
                    <button v-if="canCopy" @click="copy">Copy image</button>
                    <a class="button" :href="src" :download="name + '.png'">Save image</a>
                    <a class="button" :href="post" target="_blank" rel="noopener">Post on X</a>
                    <button class="close" @click="$refs.dialog.close()">Close</button>
                </nav>
                <p>{{note || 'To show the picture in a post on X, copy or save it and attach it yourself.'}}</p>
            </div>
        </dialog>`,
    data() {
        return {
            file: null,
            src: '',
            note: '',
            canCopy: typeof ClipboardItem != 'undefined' && Boolean(navigator.clipboard?.write),
        };
    },
    computed: {
        canShare() {
            return Boolean(this.file && navigator.canShare?.({ files: [this.file] }));
        },
        url() {
            return document.querySelector('link[rel=canonical]').href;
        },
        post() {
            return `https://x.com/intent/post?${new URLSearchParams({ text: this.text, url: this.url })}`;
        },
    },
    methods: {
        async open() {
            const image = await this.makeImage();
            this.note = '';
            this.file = Vue.markRaw(new File([image], `${this.name}.png`, { type: 'image/png' }));
            this.src = URL.createObjectURL(image);
            this.$refs.dialog.showModal();
        },
        closed() {
            URL.revokeObjectURL(this.src);
            this.src = '';
            this.file = null;
        },
        async attempt(action, done) {
            try {
                await action();
                this.note = done;
            } catch (error) {
                // Not if the user just closed the share menu
                if (error.name != 'AbortError') {
                    this.note = 'That did not work in this browser';
                }
            }
        },
        share() {
            this.attempt(() => navigator.share({ files: [this.file], text: `${this.text} ${this.url}` }), '');
        },
        copy() {
            this.attempt(() => navigator.clipboard.write([new ClipboardItem({ 'image/png': this.file })]), 'Image copied');
        },
    },
};
