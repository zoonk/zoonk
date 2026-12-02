import { defineRule } from "@oxlint/plugins";

const AUDIO = new Set(["Audio", "AudioContext", "webkitAudioContext"]);

function isTest(context) {
  return /\.(?:test|spec)\.[cm]?[jt]sx?$/u.test(context.filename);
}

export default defineRule({
  createOnce(context) {
    return {
      CallExpression(node) {
        const { callee } = node;

        if (
          callee.type === "MemberExpression" &&
          !callee.computed &&
          callee.property.name === "vibrate" &&
          !isTest(context)
        ) {
          context.report({ messageId: "haptic", node: callee.property });
        }
      },
      NewExpression(node) {
        if (node.callee.type === "Identifier" && AUDIO.has(node.callee.name) && !isTest(context)) {
          context.report({ data: { name: node.callee.name }, messageId: "sound", node });
        }
      },
    };
  },

  meta: {
    docs: { description: "Sounds and haptics play through the shared player." },
    messages: {
      haptic:
        "A haptic belongs to its sound: play both with `playSound` (`@zoonk/ui/lib/sounds`), which reads the pattern from the sound's score.",
      sound:
        "`new {{name}}` here plays outside the app's player. An effect is `playSound(name, { silent })` from `@zoonk/ui/lib/sounds`, with the learner's Sounds setting as `silent`: it gives way to speech and calls and never overlaps itself. A lesson's recording plays through the speech player (`@zoonk/learn/speech`).",
    },
    schema: [],
    type: "problem",
  },
});
