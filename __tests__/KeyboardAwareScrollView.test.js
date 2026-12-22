import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Keyboard } from 'react-native';
import { KeyboardAwareScrollView } from '../src/components/ui/KeyboardAwareScrollView';

describe('KeyboardAwareScrollView', () => {
  test('registers keyboard listeners and removes them cleanly on unmount', async () => {
    const mockRemoveShow = jest.fn();
    const mockRemoveHide = jest.fn();
    const listeners = {};

    const addSpy = jest.spyOn(Keyboard, 'addListener').mockImplementation((eventName, cb) => {
      listeners[eventName] = cb;
      return {
        remove: eventName.includes('Show') ? mockRemoveShow : mockRemoveHide,
      };
    });

    let tree;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <KeyboardAwareScrollView>
          <></>
        </KeyboardAwareScrollView>,
      );
    });

    expect(addSpy).toHaveBeenCalledTimes(2);

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });

    expect(mockRemoveShow).toHaveBeenCalledTimes(1);
    expect(mockRemoveHide).toHaveBeenCalledTimes(1);

    addSpy.mockRestore();
  });
});
